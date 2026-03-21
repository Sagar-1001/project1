import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import Peer from 'peerjs';
import Controls from './Controls';
import VideoGrid from './VideoGrid';
import Participants from './Participants';
import WaitingLobby from './WaitingLobby';

const Room = ({ userName, onRoomEnter, onRoomExit }) => {
  const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
  const { roomId } = useParams();
  const navigate = useNavigate();
  
  const [actualUserName] = useState(userName || `Guest-${Math.floor(Math.random() * 10000)}`);
  const [myStream, setMyStream] = useState(null);
  const [screenStream, setScreenStream] = useState(null);
  const [participants, setParticipants] = useState({});
  const [peerStreams, setPeerStreams] = useState({});
  const [messages, setMessages] = useState([]);
  
  const [isAudioEnabled, setIsAudioEnabled] = useState(true);
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isParticipantsOpen, setIsParticipantsOpen] = useState(false);
  const [isRoomCreator, setIsRoomCreator] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState('connecting');
  const [roomIdCopied, setRoomIdCopied] = useState(false);
  
  // Recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  
  const socketRef = useRef(null);
  const peerRef = useRef(null);
  const myPeerIdRef = useRef(null);
  const myVideoRef = useRef(null);
  const peerConnectionsRef = useRef({});
  const streamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const mountedRef = useRef(true);
  
  // Recording refs
  const mediaRecorderRef = useRef(null);
  const recordingIntervalRef = useRef(null);
  const recordedChunksRef = useRef([]);
  
  const copyRoomId = useCallback(() => {
    navigator.clipboard.writeText(roomId)
      .then(() => {
        setRoomIdCopied(true);
        setTimeout(() => setRoomIdCopied(false), 2000);
      })
      .catch(err => {
        const textArea = document.createElement('textarea');
        textArea.value = roomId;
        textArea.style.position = 'fixed';
        textArea.style.left = '-999999px';
        document.body.appendChild(textArea);
        textArea.select();
        try {
          document.execCommand('copy');
          setRoomIdCopied(true);
          setTimeout(() => setRoomIdCopied(false), 2000);
        } catch (err) {
          console.error('Copy failed:', err);
        }
        document.body.removeChild(textArea);
      });
  }, [roomId]);
  
  const cleanup = useCallback(() => {
    // Stop recording if active
    if (recordingIntervalRef.current) {
      clearInterval(recordingIntervalRef.current);
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach(track => track.stop());
      screenStreamRef.current = null;
    }
    
    Object.entries(peerConnectionsRef.current).forEach(([userId, connection]) => {
      try {
        connection.close();
      } catch (e) {}
    });
    peerConnectionsRef.current = {};
    
    if (peerRef.current) {
      try {
        peerRef.current.destroy();
      } catch (e) {}
      peerRef.current = null;
    }
    
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    
    sessionStorage.removeItem('isCreatingMeeting');
    sessionStorage.removeItem('roomType');
    sessionStorage.removeItem('createdRoomId');
  }, []); // REMOVED stopRecording from dependencies
  
  const addPeerStream = useCallback((userId, stream) => {
    if (!mountedRef.current) return;
    
    setPeerStreams(prev => {
      return { ...prev, [userId]: stream };
    });
  }, []);
  
  const removePeerStream = useCallback((userId) => {
    if (!mountedRef.current) return;
    
    setPeerStreams(prev => {
      const newStreams = { ...prev };
      delete newStreams[userId];
      return newStreams;
    });
    
    if (peerConnectionsRef.current[userId]) {
      try {
        peerConnectionsRef.current[userId].close();
      } catch (e) {}
      delete peerConnectionsRef.current[userId];
    }
  }, []);
  
  const callUser = useCallback((targetUserId, targetUserName) => {
    if (!peerRef.current || !streamRef.current) {
      return;
    }
    
    if (peerConnectionsRef.current[targetUserId]) {
      return;
    }
    
    try {
      const call = peerRef.current.call(targetUserId, streamRef.current);
      
      if (!call) {
        return;
      }
      
      peerConnectionsRef.current[targetUserId] = call;
      
      call.on('stream', (remoteStream) => {
        addPeerStream(targetUserId, remoteStream);
      });
      
      call.on('close', () => {
        removePeerStream(targetUserId);
      });
      
      call.on('error', (error) => {
        removePeerStream(targetUserId);
      });
      
    } catch (error) {}
  }, [addPeerStream, removePeerStream]);
  
  // Add user to MongoDB participants when joining
  const joinMeetingViaAPI = useCallback(async (meetingId) => {
    const token = localStorage.getItem('token');
    
    if (!token) {
      console.log('⚠️ No token, skipping MongoDB join');
      return;
    }
    
    try {
      console.log('📞 Updating MongoDB - joining meeting:', meetingId);
      const response = await fetch(`${API_URL}/api/meetings/${meetingId}/join`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });
      
      if (response.ok) {
        const data = await response.json();
        console.log('✅ Added to participants in MongoDB');
      } else if (response.status === 404) {
        console.log('⚠️ Meeting not found in database (instant meeting by guest) - skipping MongoDB update');
      } else {
        const data = await response.json();
        console.log('⚠️ Join API response:', data.message);
      }
    } catch (error) {
      console.error('❌ Error joining via API:', error);
    }
  }, [API_URL]);
  
  // RECORDING FUNCTIONS
  const startRecording = useCallback(async () => {
    try {
      if (!streamRef.current) {
        alert('Cannot start recording: No media stream available');
        return;
      }

      // Create canvas for combining all videos
      const canvas = document.createElement('canvas');
      canvas.width = 1920;
      canvas.height = 1080;
      const ctx = canvas.getContext('2d');

      // Create audio context for mixing audio
      const audioContext = new AudioContext();
      const audioDestination = audioContext.createMediaStreamDestination();

      // Add local audio
      if (streamRef.current.getAudioTracks().length > 0) {
        const audioSource = audioContext.createMediaStreamSource(streamRef.current);
        audioSource.connect(audioDestination);
      }

      // Add remote audio from all peers
      Object.values(peerStreams).forEach(stream => {
        if (stream.getAudioTracks().length > 0) {
          const audioSource = audioContext.createMediaStreamSource(stream);
          audioSource.connect(audioDestination);
        }
      });

      // Get canvas stream
      const canvasStream = canvas.captureStream(30); // 30 FPS
      
      // Combine video from canvas with mixed audio
      const combinedStream = new MediaStream([
        ...canvasStream.getVideoTracks(),
        ...audioDestination.stream.getAudioTracks()
      ]);

      // Function to draw all videos to canvas
      const drawVideos = () => {
        if (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') return;

        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const videos = document.querySelectorAll('video');
        const videoCount = videos.length;
        
        if (videoCount === 0) {
          requestAnimationFrame(drawVideos);
          return;
        }

        // Calculate grid layout
        const cols = Math.ceil(Math.sqrt(videoCount));
        const rows = Math.ceil(videoCount / cols);
        const videoWidth = canvas.width / cols;
        const videoHeight = canvas.height / rows;

        videos.forEach((video, index) => {
          if (video.readyState === video.HAVE_ENOUGH_DATA) {
            const col = index % cols;
            const row = Math.floor(index / cols);
            const x = col * videoWidth;
            const y = row * videoHeight;

            ctx.drawImage(video, x, y, videoWidth, videoHeight);
          }
        });

        requestAnimationFrame(drawVideos);
      };

      // Start drawing
      drawVideos();

      // Try different codec options for better compatibility
      let options;
      let selectedMimeType = '';
      
      // Try VP8 first (better Windows compatibility than VP9)
      if (MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')) {
        options = { mimeType: 'video/webm;codecs=vp8,opus', videoBitsPerSecond: 2500000 };
        selectedMimeType = 'video/webm;codecs=vp8,opus';
      } 
      // Try H.264 (best compatibility, works on all platforms)
      else if (MediaRecorder.isTypeSupported('video/webm;codecs=h264,opus')) {
        options = { mimeType: 'video/webm;codecs=h264,opus', videoBitsPerSecond: 2500000 };
        selectedMimeType = 'video/webm;codecs=h264,opus';
      }
      // Try VP9 (Chrome default)
      else if (MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')) {
        options = { mimeType: 'video/webm;codecs=vp9,opus', videoBitsPerSecond: 2500000 };
        selectedMimeType = 'video/webm;codecs=vp9,opus';
      }
      // Fallback to default WebM
      else {
        options = { mimeType: 'video/webm', videoBitsPerSecond: 2500000 };
        selectedMimeType = 'video/webm';
      }

      console.log('📹 Recording with codec:', selectedMimeType);

      const mediaRecorder = new MediaRecorder(combinedStream, options);
      mediaRecorderRef.current = mediaRecorder;
      recordedChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: selectedMimeType });
        
        // Generate timestamp for filename
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
        const videoFileName = `meeting-recording-${timestamp}.webm`;
        const htmlFileName = `PLAY-recording-${timestamp}.html`;
        
        // Create object URL for the video
        const videoUrl = URL.createObjectURL(blob);
        
        // Download the video file
        const a = document.createElement('a');
        a.href = videoUrl;
        a.download = videoFileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        
        // Create HTML player file with embedded video data URL
        const reader = new FileReader();
        reader.onloadend = function() {
          const base64data = reader.result;
          
          const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Meeting Recording Player</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
        }
        .container {
            background: white;
            border-radius: 20px;
            box-shadow: 0 20px 60px rgba(0,0,0,0.3);
            max-width: 1200px;
            width: 100%;
            padding: 40px;
        }
        h1 {
            color: #333;
            margin-bottom: 10px;
            font-size: 28px;
        }
        .timestamp {
            color: #666;
            font-size: 14px;
            margin-bottom: 30px;
        }
        video {
            width: 100%;
            border-radius: 10px;
            background: #000;
            box-shadow: 0 10px 30px rgba(0,0,0,0.2);
        }
        .controls {
            margin-top: 20px;
            display: flex;
            gap: 10px;
            flex-wrap: wrap;
        }
        button {
            background: #667eea;
            color: white;
            border: none;
            padding: 12px 24px;
            border-radius: 8px;
            font-size: 14px;
            font-weight: 600;
            cursor: pointer;
            transition: all 0.3s;
        }
        button:hover {
            background: #5568d3;
            transform: translateY(-2px);
            box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
        }
        .info-box {
            background: #f7f9fc;
            border-left: 4px solid #667eea;
            padding: 15px 20px;
            margin-top: 20px;
            border-radius: 8px;
        }
        .info-box h3 {
            color: #667eea;
            font-size: 16px;
            margin-bottom: 8px;
        }
        .info-box p {
            color: #666;
            font-size: 14px;
            line-height: 1.6;
        }
        .note {
            background: #fff3cd;
            border-left: 4px solid #ffc107;
            padding: 15px 20px;
            margin-top: 20px;
            border-radius: 8px;
        }
        .note p {
            color: #856404;
            font-size: 14px;
            margin: 0;
        }
    </style>
</head>
<body>
    <div class="container">
        <h1>🎥 Meeting Recording</h1>
        <p class="timestamp">Recorded on ${new Date().toLocaleString()}</p>
        
        <video id="videoPlayer" controls>
            <source src="${base64data}" type="${selectedMimeType}">
            Your browser does not support the video tag.
        </video>
        
        <div class="controls">
            <button onclick="document.getElementById('videoPlayer').play()">▶️ Play</button>
            <button onclick="document.getElementById('videoPlayer').pause()">⏸️ Pause</button>
            <button onclick="document.getElementById('videoPlayer').currentTime = 0">⏮️ Restart</button>
            <button onclick="toggleFullscreen()">⛶ Fullscreen</button>
            <button onclick="changeSpeed(0.5)">0.5x</button>
            <button onclick="changeSpeed(1)">1x</button>
            <button onclick="changeSpeed(1.5)">1.5x</button>
            <button onclick="changeSpeed(2)">2x</button>
        </div>
        
        <div class="info-box">
            <h3>✅ Ready to Play!</h3>
            <p>This recording is embedded in this HTML file. You can:</p>
            <ul style="margin-top: 10px; padding-left: 20px;">
                <li style="margin-bottom: 5px;">Play it directly in your browser</li>
                <li style="margin-bottom: 5px;">Share this single HTML file with others</li>
                <li>No need to keep the .webm file separately</li>
            </ul>
        </div>
        
        <div class="note">
            <p><strong>💡 Tip:</strong> If the video doesn't play, try opening this file in Chrome, Firefox, or Edge browser.</p>
        </div>
    </div>
    
    <script>
        function toggleFullscreen() {
            const video = document.getElementById('videoPlayer');
            if (!document.fullscreenElement) {
                video.requestFullscreen();
            } else {
                document.exitFullscreen();
            }
        }
        
        function changeSpeed(speed) {
            document.getElementById('videoPlayer').playbackRate = speed;
        }
    </script>
</body>
</html>`;
          
          // Download the HTML player with embedded video
          const htmlBlob = new Blob([htmlContent], { type: 'text/html' });
          const htmlUrl = URL.createObjectURL(htmlBlob);
          const htmlLink = document.createElement('a');
          htmlLink.href = htmlUrl;
          htmlLink.download = htmlFileName;
          document.body.appendChild(htmlLink);
          htmlLink.click();
          document.body.removeChild(htmlLink);
          
          // Cleanup
          setTimeout(() => {
            URL.revokeObjectURL(videoUrl);
            URL.revokeObjectURL(htmlUrl);
          }, 100);
          
          // Show success message
          alert(
            '✅ Recording saved successfully!\n\n' +
            '📁 Files downloaded:\n' +
            `1. ${videoFileName} (backup)\n` +
            `2. ${htmlFileName} (PLAY THIS ONE)\n\n` +
            '🎬 TO WATCH:\n' +
            `Double-click "${htmlFileName}"\n` +
            'Video is embedded inside - no need for separate files!\n\n' +
            '💡 This single HTML file contains everything!'
          );
        };
        
        // Convert blob to base64
        reader.readAsDataURL(blob);
        
        // Reset
        recordedChunksRef.current = [];
        setRecordingTime(0);
      };

      mediaRecorder.start(1000); // Collect data every second
      setIsRecording(true);

      // Start timer
      const startTime = Date.now();
      recordingIntervalRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - startTime) / 1000);
        setRecordingTime(elapsed);
      }, 1000);

      console.log('✅ Recording started');
      
      // Notify other participants
      if (socketRef.current) {
        socketRef.current.emit('recording-started', roomId);
      }

    } catch (error) {
      console.error('❌ Error starting recording:', error);
      alert('Failed to start recording. Please try again.');
    }
  }, [roomId, peerStreams]);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current);
        recordingIntervalRef.current = null;
      }

      console.log('⏹️ Recording stopped');
      
      // Notify other participants
      if (socketRef.current) {
        socketRef.current.emit('recording-stopped', roomId);
      }
    }
  }, [roomId]);

  const toggleRecording = useCallback(() => {
    if (isRecording) {
      // Inline stop logic to avoid circular dependency
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
        setIsRecording(false);
        
        if (recordingIntervalRef.current) {
          clearInterval(recordingIntervalRef.current);
          recordingIntervalRef.current = null;
        }

        console.log('⏹️ Recording stopped');
        
        if (socketRef.current) {
          socketRef.current.emit('recording-stopped', roomId);
        }
      }
    } else {
      startRecording();
    }
  }, [isRecording, startRecording, roomId]);
  
  useEffect(() => {
    const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';
    mountedRef.current = true;
    
    // CRITICAL FIX: Read roomType from sessionStorage at the start
    const storedRoomType = sessionStorage.getItem('roomType') || 'public';
    const isCreating = sessionStorage.getItem('isCreatingMeeting') === 'true';
    
    console.log('🏠 Room component loading:');
    console.log('   Room Type from session:', storedRoomType);
    console.log('   Is Creating:', isCreating);
    console.log('   Room ID:', roomId);
    
    navigator.mediaDevices.getUserMedia({ video: true, audio: true })
      .then(stream => {
        if (!mountedRef.current) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }
        
        streamRef.current = stream;
        setMyStream(stream);
        
        if (myVideoRef.current) {
          myVideoRef.current.srcObject = stream;
        }
        
        const peer = new Peer(undefined, {
          host: '0.peerjs.com',
          port: 443,
          path: '/',
          secure: true,
          config: {
            iceServers: [
              { urls: 'stun:stun.l.google.com:19302' },
              { urls: 'stun:stun1.l.google.com:19302' },
              { urls: 'stun:stun2.l.google.com:19302' },
              { urls: 'stun:stun3.l.google.com:19302' },
              { urls: 'stun:stun4.l.google.com:19302' }
            ],
            sdpSemantics: 'unified-plan'
          }
        });
        
        peerRef.current = peer;
        
        peer.on('open', (peerId) => {
          if (!mountedRef.current) return;
          
          myPeerIdRef.current = peerId;
          
          // FIXED: Only add to participants if NOT the creator
          if (!isCreating) {
            // Non-creator joining - add them to participants in MongoDB
            joinMeetingViaAPI(roomId);
          }
          
          const socket = io(SOCKET_URL, {
            transports: ['websocket', 'polling'],
            reconnection: true,
            reconnectionAttempts: 5,
            reconnectionDelay: 1000,
            timeout: 20000
          });
          
          socketRef.current = socket;
          
          socket.on('connect', () => {
            if (!mountedRef.current) return;
            
            setConnectionStatus('connected');
            
            console.log('🔌 Socket connected');
            console.log('   Is Creating:', isCreating);
            console.log('   Room Type:', storedRoomType);
            console.log('   Peer ID:', peerId);
            
            if (isCreating) {
              // Creator joins directly
              console.log('✅ Creator joining directly with room type:', storedRoomType);
              socket.emit('join-room', roomId, peerId, actualUserName, storedRoomType);
            } else {
              // Non-creator requests to join
              console.log('📥 Non-creator requesting to join');
              socket.emit('request-join-room', roomId, peerId, actualUserName);
            }
          });
          
          socket.on('connect_error', (error) => {
            console.error('❌ Socket connect error:', error);
            setConnectionStatus('failed');
          });
          
          // CRITICAL FIX: Use storedRoomType instead of hardcoded 'public'
          socket.on('join-approved', (approvedRoomId) => {
            if (!mountedRef.current) return;
            console.log('✅ Join approved for room:', approvedRoomId);
            console.log('   Using room type:', storedRoomType);
            setConnectionStatus('connected');
            // This was the bug - was passing 'public' always!
            socket.emit('join-room', approvedRoomId, peerId, actualUserName, storedRoomType);
          });
          
          socket.on('join-denied', (message) => {
            console.log('❌ Join denied:', message);
            alert(message || 'The host denied your request to join');
            cleanup();
            navigate('/');
          });
          
          socket.on('waiting-for-approval', (message) => {
            if (!mountedRef.current) return;
            console.log('⏳ Waiting for approval:', message);
            setConnectionStatus('waiting');
          });
          
          socket.on('creator-status', (isCreator) => {
            if (!mountedRef.current) return;
            console.log('👤 Creator status from backend:', isCreator);
            
            // FIXED: If user is creating the meeting, they are the creator
            // Backend might return false if comparing PeerJS ID vs MongoDB ID
            const isCreating = sessionStorage.getItem('isCreatingMeeting') === 'true';
            const actualIsCreator = isCreating || isCreator;
            
            console.log('👤 Is creating from session:', isCreating);
            console.log('👤 Final creator status:', actualIsCreator);
            
            setIsRoomCreator(actualIsCreator);
          });
          
          socket.on('all-participants', (participantsList) => {
            if (!mountedRef.current) return;
            
            const participantsObj = {};
            participantsList.forEach(p => {
              participantsObj[p.userId] = p;
            });
            setParticipants(participantsObj);
          });
          
          socket.on('user-joined', (userData) => {
            if (!mountedRef.current) return;
            
            setParticipants(prev => ({
              ...prev,
              [userData.userId]: userData
            }));
          });
          
          socket.on('call-user', ({ targetUserId, targetUserName }) => {
            if (!mountedRef.current) return;
            
            setTimeout(() => {
              if (mountedRef.current) {
                callUser(targetUserId, targetUserName);
              }
            }, 1000);
          });
          
          socket.on('user-left', (userId) => {
            if (!mountedRef.current) return;
            
            removePeerStream(userId);
            
            setParticipants(prev => {
              const newParticipants = { ...prev };
              delete newParticipants[userId];
              return newParticipants;
            });
          });
          
          socket.on('participant-video-toggle', (userId, enabled) => {
            if (!mountedRef.current) return;
            setParticipants(prev => ({
              ...prev,
              [userId]: { ...prev[userId], videoEnabled: enabled }
            }));
          });
          
          socket.on('participant-audio-toggle', (userId, enabled) => {
            if (!mountedRef.current) return;
            setParticipants(prev => ({
              ...prev,
              [userId]: { ...prev[userId], audioEnabled: enabled }
            }));
          });
          
          socket.on('participant-screen-share', (userId, isSharing) => {
            if (!mountedRef.current) return;
            setParticipants(prev => ({
              ...prev,
              [userId]: { ...prev[userId], isScreenSharing: isSharing }
            }));
          });
          
          socket.on('receive-message', (messageData) => {
            if (!mountedRef.current) return;
            setMessages(prev => {
              const isDuplicate = prev.some(msg =>
                msg.userId === messageData.userId &&
                msg.message === messageData.message &&
                Math.abs(msg.timestamp - messageData.timestamp) < 2000
              );
              
              if (isDuplicate) return prev;
              
              return [...prev, {
                id: `${messageData.timestamp}-${messageData.userId}`,
                ...messageData
              }];
            });
          });
          
          socket.on('recording-started', (data) => {
            if (!mountedRef.current) return;
            console.log('📹 Recording started by host');
          });

          socket.on('recording-stopped', (data) => {
            if (!mountedRef.current) return;
            console.log('⏹️ Recording stopped by host');
          });
          
          // Admin control listeners
          // Admin Controls - Host can force mute/unmute/video/kick
          socket.on('admin-force-audio', (enable) => {
            if (!mountedRef.current) return;
            console.log(`👑 Host ${enable ? 'unmuted' : 'muted'} you`);
            
            if (streamRef.current) {
              const audioTrack = streamRef.current.getAudioTracks()[0];
              if (audioTrack) {
                audioTrack.enabled = enable;
                setIsAudioEnabled(enable);
              }
            }
            
            alert(`The host has ${enable ? 'unmuted' : 'muted'} your microphone`);
          });
          
          socket.on('admin-force-video', (enable) => {
            if (!mountedRef.current) return;
            console.log(`👑 Host ${enable ? 'enabled' : 'disabled'} your camera`);
            
            if (streamRef.current) {
              const videoTrack = streamRef.current.getVideoTracks()[0];
              if (videoTrack) {
                videoTrack.enabled = enable;
                setIsVideoEnabled(enable);
              }
            }
            
            alert(`The host has ${enable ? 'turned on' : 'turned off'} your camera`);
          });
          
          // Lock/Unlock Controls - Prevents user from turning on mic/camera
          socket.on('admin-lock-audio', () => {
            if (!mountedRef.current) return;
            console.log('🔒 Host locked your microphone');
            
            if (streamRef.current) {
              const audioTrack = streamRef.current.getAudioTracks()[0];
              if (audioTrack) {
                audioTrack.enabled = false;
                setIsAudioEnabled(false);
              }
            }
            
            // Store locked state
            sessionStorage.setItem('audioLocked', 'true');
            alert('The host has locked your microphone. You cannot turn it back on.');
          });
          
          socket.on('admin-unlock-audio', () => {
            if (!mountedRef.current) return;
            console.log('🔓 Host unlocked your microphone');
            
            sessionStorage.removeItem('audioLocked');
            alert('The host has unlocked your microphone. You can now control it.');
          });
          
          socket.on('admin-lock-video', () => {
            if (!mountedRef.current) return;
            console.log('🔒 Host locked your camera');
            
            if (streamRef.current) {
              const videoTrack = streamRef.current.getVideoTracks()[0];
              if (videoTrack) {
                videoTrack.enabled = false;
                setIsVideoEnabled(false);
              }
            }
            
            // Store locked state
            sessionStorage.setItem('videoLocked', 'true');
            alert('The host has locked your camera. You cannot turn it back on.');
          });
          
          socket.on('admin-unlock-video', () => {
            if (!mountedRef.current) return;
            console.log('🔓 Host unlocked your camera');
            
            sessionStorage.removeItem('videoLocked');
            alert('The host has unlocked your camera. You can now control it.');
          });
          
          socket.on('kicked-from-room', (message) => {
            if (!mountedRef.current) return;
            console.log('👑 You were kicked by the host');
            
            alert(message || 'You have been removed from the meeting by the host');
            cleanup();
            navigate('/');
          });
          
          socket.on('disconnect', (reason) => {
            setConnectionStatus('disconnected');
          });
        });
        
        peer.on('call', (call) => {
          if (!mountedRef.current) return;
          
          call.answer(streamRef.current);
          
          peerConnectionsRef.current[call.peer] = call;
          
          call.on('stream', (remoteStream) => {
            if (!mountedRef.current) return;
            addPeerStream(call.peer, remoteStream);
          });
          
          call.on('close', () => {
            removePeerStream(call.peer);
          });
          
          call.on('error', (error) => {
            removePeerStream(call.peer);
          });
        });
        
        peer.on('error', (error) => {
          if (error.type === 'network') {
            setConnectionStatus('failed');
          }
        });
        
        peer.on('close', () => {});
        
        peer.on('disconnected', () => {});
        
      })
      .catch(error => {
        console.error('❌ Media access error:', error);
        alert('Cannot access camera/microphone. Please check permissions and try again.');
        setConnectionStatus('failed');
        navigate('/');
      });
    
    return () => {
      mountedRef.current = false;
      cleanup();
    };
  }, [roomId, actualUserName, navigate, callUser, addPeerStream, removePeerStream, cleanup, joinMeetingViaAPI]);
  
  useEffect(() => {
    if (onRoomEnter) onRoomEnter();
    return () => {
      if (onRoomExit) onRoomExit();
    };
  }, [onRoomEnter, onRoomExit]);
  
  const toggleAudio = useCallback(() => {
    if (!streamRef.current) return;
    
    // Check if audio is locked by host
    if (sessionStorage.getItem('audioLocked') === 'true') {
      alert('Your microphone is locked by the host. You cannot turn it on.');
      return;
    }
    
    const audioTrack = streamRef.current.getAudioTracks()[0];
    if (audioTrack) {
      audioTrack.enabled = !audioTrack.enabled;
      setIsAudioEnabled(audioTrack.enabled);
      
      if (socketRef.current && myPeerIdRef.current) {
        socketRef.current.emit('toggle-audio', roomId, myPeerIdRef.current, audioTrack.enabled);
      }
    }
  }, [roomId]);
  
  const toggleVideo = useCallback(() => {
    if (!streamRef.current) return;
    
    // Check if video is locked by host
    if (sessionStorage.getItem('videoLocked') === 'true') {
      alert('Your camera is locked by the host. You cannot turn it on.');
      return;
    }
    
    const videoTrack = streamRef.current.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.enabled = !videoTrack.enabled;
      setIsVideoEnabled(videoTrack.enabled);
      
      if (socketRef.current && myPeerIdRef.current) {
        socketRef.current.emit('toggle-video', roomId, myPeerIdRef.current, videoTrack.enabled);
      }
    }
  }, [roomId]);
  
  const toggleScreenShare = useCallback(async () => {
    if (!isScreenSharing) {
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({ 
          video: { cursor: 'always' },
          audio: false
        });
        
        screenStreamRef.current = stream;
        setScreenStream(stream);
        
        const screenTrack = stream.getVideoTracks()[0];
        
        const originalVideoTrack = streamRef.current.getVideoTracks()[0];
        
        Object.values(peerConnectionsRef.current).forEach(connection => {
          try {
            const sender = connection.peerConnection
              .getSenders()
              .find(s => s.track && s.track.kind === 'video');
            
            if (sender) {
              sender.replaceTrack(screenTrack)
                .catch(e => {});
            }
          } catch (e) {}
        });
        
        if (myVideoRef.current) {
          myVideoRef.current.srcObject = stream;
        }
        
        setIsScreenSharing(true);
        
        if (socketRef.current && myPeerIdRef.current) {
          socketRef.current.emit('start-screen-share', roomId, myPeerIdRef.current);
        }
        
        screenTrack.onended = () => {
          stopScreenShare(originalVideoTrack);
        };
        
      } catch (error) {
        if (error.name !== 'NotAllowedError') {
          alert('Failed to share screen. Please try again.');
        }
      }
    } else {
      const originalVideoTrack = streamRef.current.getVideoTracks()[0];
      stopScreenShare(originalVideoTrack);
    }
  }, [isScreenSharing, roomId]);
  
  const stopScreenShare = useCallback((originalVideoTrack) => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach(track => track.stop());
      screenStreamRef.current = null;
    }
    setScreenStream(null);
    
    if (streamRef.current && originalVideoTrack) {
      Object.values(peerConnectionsRef.current).forEach(connection => {
        try {
          const sender = connection.peerConnection
            .getSenders()
            .find(s => s.track && s.track.kind === 'video');
          
          if (sender) {
            sender.replaceTrack(originalVideoTrack)
              .catch(e => {});
          }
        } catch (e) {}
      });
      
      if (myVideoRef.current) {
        myVideoRef.current.srcObject = streamRef.current;
      }
    }
    
    setIsScreenSharing(false);
    
    if (socketRef.current && myPeerIdRef.current) {
      socketRef.current.emit('stop-screen-share', roomId, myPeerIdRef.current);
    }
  }, [roomId]);
  
  const sendMessage = useCallback((message) => {
    if (!message.trim() || !socketRef.current || !myPeerIdRef.current) return;
    
    socketRef.current.emit('send-message', roomId, message, myPeerIdRef.current, actualUserName);
  }, [roomId, actualUserName]);
  
  const leaveMeeting = useCallback(() => {
    cleanup();
    navigate('/');
  }, [navigate, cleanup]);
  
  const toggleChat = useCallback(() => {
    setIsChatOpen(prev => !prev);
    setIsParticipantsOpen(false);
  }, []);
  
  const toggleParticipants = useCallback(() => {
    setIsParticipantsOpen(prev => !prev);
    setIsChatOpen(false);
  }, []);
  
  // ADMIN CONTROLS - Host can control participants
  const handleToggleParticipantAudio = useCallback((userId, newState) => {
    if (!isRoomCreator || !socketRef.current) return;
    
    console.log(`👑 Host toggling audio for ${userId}: ${newState}`);
    socketRef.current.emit('admin-toggle-audio', roomId, userId, newState);
  }, [isRoomCreator, roomId]);
  
  const handleToggleParticipantVideo = useCallback((userId, newState) => {
    if (!isRoomCreator || !socketRef.current) return;
    
    console.log(`👑 Host toggling video for ${userId}: ${newState}`);
    socketRef.current.emit('admin-toggle-video', roomId, userId, newState);
  }, [isRoomCreator, roomId]);
  
  const handleLockParticipantAudio = useCallback((userId) => {
    if (!isRoomCreator || !socketRef.current) return;
    
    console.log(`👑 Host locking audio for ${userId}`);
    socketRef.current.emit('admin-lock-audio', roomId, userId);
  }, [isRoomCreator, roomId]);
  
  const handleUnlockParticipantAudio = useCallback((userId) => {
    if (!isRoomCreator || !socketRef.current) return;
    
    console.log(`👑 Host unlocking audio for ${userId}`);
    socketRef.current.emit('admin-unlock-audio', roomId, userId);
  }, [isRoomCreator, roomId]);
  
  const handleLockParticipantVideo = useCallback((userId) => {
    if (!isRoomCreator || !socketRef.current) return;
    
    console.log(`👑 Host locking video for ${userId}`);
    socketRef.current.emit('admin-lock-video', roomId, userId);
  }, [isRoomCreator, roomId]);
  
  const handleUnlockParticipantVideo = useCallback((userId) => {
    if (!isRoomCreator || !socketRef.current) return;
    
    console.log(`👑 Host unlocking video for ${userId}`);
    socketRef.current.emit('admin-unlock-video', roomId, userId);
  }, [isRoomCreator, roomId]);
  
  const handleKickParticipant = useCallback((userId) => {
    if (!isRoomCreator || !socketRef.current) return;
    
    console.log(`👑 Host kicking participant: ${userId}`);
    socketRef.current.emit('admin-kick-participant', roomId, userId);
  }, [isRoomCreator, roomId]);
  
  return (
    <div className="flex flex-col h-screen bg-black">
      <WaitingLobby 
        socketRef={socketRef} 
        isCreator={isRoomCreator} 
        roomId={roomId}
        onDenied={leaveMeeting}
      />
      
      <div className="flex items-center justify-between px-4 py-2 text-white bg-black border-b border-gray-800">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8">
            <img src="/vidula-new-logo.svg" alt="Vidula" className="object-contain w-full h-full" />
          </div>
          <span className="text-gray-500">|</span>
          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-300 font-mono">{roomId}</span>
            <button
              onClick={copyRoomId}
              className="px-2 py-1 text-xs font-medium text-white transition-colors bg-gray-700 rounded hover:bg-gray-600"
              title="Copy Room ID"
            >
              {roomIdCopied ? 'Copied!' : 'Copy'}
            </button>
          </div>
          <span className={`ml-2 px-2 py-1 text-xs rounded-full ${
            connectionStatus === 'connected' ? 'bg-green-600' :
            connectionStatus === 'connecting' ? 'bg-yellow-600' :
            connectionStatus === 'waiting' ? 'bg-blue-600' :
            'bg-red-600'
          }`}>
            {connectionStatus}
          </span>
        </div>
        <div className="text-sm">
          <span>{Object.keys(participants).length} participant{Object.keys(participants).length !== 1 ? 's' : ''}</span>
        </div>
      </div>
      
      <div className="relative flex flex-1 overflow-hidden">
        <div className="flex flex-col flex-1 overflow-hidden">
          <VideoGrid 
            peers={peerStreams}
            myStream={myStream} 
            myVideoRef={myVideoRef} 
            isScreenSharing={isScreenSharing} 
            userName={actualUserName} 
            myPeerId={myPeerIdRef.current} 
            participants={participants}
            isRoomCreator={isRoomCreator} 
          />
        </div>
        
        {isParticipantsOpen && (
          <div className="w-80 bg-[#1a1a1a] border-l border-[#333] overflow-y-auto">
            <Participants 
              participants={participants} 
              currentUserId={myPeerIdRef.current}
              isRoomCreator={isRoomCreator}
              onToggleParticipantAudio={handleToggleParticipantAudio}
              onToggleParticipantVideo={handleToggleParticipantVideo}
              onLockParticipantAudio={handleLockParticipantAudio}
              onUnlockParticipantAudio={handleUnlockParticipantAudio}
              onLockParticipantVideo={handleLockParticipantVideo}
              onUnlockParticipantVideo={handleUnlockParticipantVideo}
              onKickParticipant={handleKickParticipant}
            />
          </div>
        )}
        
        {isChatOpen && (
          <div 
            style={{ 
              position: 'fixed', 
              right: 0, 
              top: 0, 
              bottom: 72, 
              width: '320px',
              zIndex: 1000, 
              backgroundColor: '#1a1a1a',
              borderLeft: '1px solid #333',
              boxShadow: '-2px 0 10px rgba(0,0,0,0.3)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden'
            }}
          >
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '12px 16px',
              borderBottom: '1px solid #333',
              backgroundColor: '#1a1a1a'
            }}>
              <h2 style={{ margin: 0, fontSize: '18px', color: 'white', fontWeight: '600' }}>Chat</h2>
              <button 
                onClick={() => setIsChatOpen(false)}
                style={{
                  backgroundColor: '#dc2626',
                  color: 'white',
                  border: 'none',
                  borderRadius: '50%',
                  width: '32px',
                  height: '32px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  transition: 'background-color 0.2s'
                }}
                onMouseOver={(e) => e.target.style.backgroundColor = '#b91c1c'}
                onMouseOut={(e) => e.target.style.backgroundColor = '#dc2626'}
              >
                ×
              </button>
            </div>
            
            <div style={{
              flex: 1,
              overflowY: 'auto',
              padding: '16px',
              color: 'white'
            }}>
              {messages.length === 0 ? (
                <div style={{ textAlign: 'center', marginTop: '50px', color: '#9ca3af' }}>
                  <p style={{ fontSize: '16px', marginBottom: '8px' }}>No messages yet</p>
                  <p style={{ fontSize: '14px' }}>
                    Start a conversation with other participants
                  </p>
                </div>
              ) : (
                messages.map((msg) => (
                  <div 
                    key={msg.id} 
                    style={{
                      textAlign: msg.userId === myPeerIdRef.current ? 'right' : 'left',
                      marginBottom: '12px'
                    }}
                  >
                    {msg.userId !== myPeerIdRef.current && (
                      <div style={{ 
                        fontSize: '13px', 
                        marginBottom: '4px', 
                        color: '#d1d5db',
                        fontWeight: '500'
                      }}>
                        {msg.userName}
                      </div>
                    )}
                    <div style={{
                      display: 'inline-block',
                      backgroundColor: msg.userId === myPeerIdRef.current ? '#2563eb' : '#374151',
                      padding: '10px 14px',
                      borderRadius: '12px',
                      maxWidth: '75%',
                      wordWrap: 'break-word'
                    }}>
                      <div style={{ fontSize: '14px', lineHeight: '1.5' }}>{msg.message}</div>
                      <div style={{ fontSize: '11px', marginTop: '4px', opacity: 0.7 }}>
                        {new Date(msg.timestamp).toLocaleTimeString([], { 
                          hour: '2-digit', 
                          minute: '2-digit' 
                        })}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
            
            <div style={{
              padding: '12px 16px',
              borderTop: '1px solid #333',
              backgroundColor: '#1a1a1a'
            }}>
              <form 
                onSubmit={(e) => {
                  e.preventDefault();
                  const input = e.target.elements.messageInput;
                  const message = input.value.trim();
                  if (message) {
                    sendMessage(message);
                    input.value = '';
                  }
                }}
                style={{ display: 'flex', gap: '8px' }}
              >
                <input
                  name="messageInput"
                  type="text"
                  placeholder="Type a message..."
                  autoComplete="off"
                  style={{
                    flex: 1,
                    backgroundColor: '#374151',
                    color: 'white',
                    border: '1px solid #4b5563',
                    borderRadius: '6px',
                    padding: '10px 12px',
                    outline: 'none',
                    fontSize: '14px'
                  }}
                  onFocus={(e) => e.target.style.borderColor = '#2563eb'}
                  onBlur={(e) => e.target.style.borderColor = '#4b5563'}
                />
                <button 
                  type="submit"
                  style={{
                    backgroundColor: '#2563eb',
                    color: 'white',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '10px 20px',
                    cursor: 'pointer',
                    fontWeight: '500',
                    fontSize: '14px',
                    transition: 'background-color 0.2s'
                  }}
                  onMouseOver={(e) => e.target.style.backgroundColor = '#1d4ed8'}
                  onMouseOut={(e) => e.target.style.backgroundColor = '#2563eb'}
                >
                  Send
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
      
      <Controls 
        toggleAudio={toggleAudio} 
        toggleVideo={toggleVideo} 
        toggleScreenShare={toggleScreenShare} 
        leaveMeeting={leaveMeeting} 
        toggleChat={toggleChat} 
        toggleParticipants={toggleParticipants}
        toggleRecording={toggleRecording}
        isAudioEnabled={isAudioEnabled} 
        isVideoEnabled={isVideoEnabled} 
        isScreenSharing={isScreenSharing} 
        isChatOpen={isChatOpen} 
        isParticipantsOpen={isParticipantsOpen}
        isRecording={isRecording}
        recordingTime={recordingTime}
        isRoomCreator={isRoomCreator}
      />
    </div>
  );
};

export default Room;