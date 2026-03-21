import { FaMicrophone, FaMicrophoneSlash, FaVideo, FaVideoSlash, FaDesktop, FaComments, FaUsers, FaPhoneSlash, FaCircle, FaStop } from 'react-icons/fa';

const Controls = ({
  toggleAudio,
  toggleVideo,
  toggleScreenShare,
  leaveMeeting,
  toggleChat,
  toggleParticipants,
  toggleRecording,
  isAudioEnabled,
  isVideoEnabled,
  isScreenSharing,
  isChatOpen,
  isParticipantsOpen,
  isRecording,
  recordingTime,
  isRoomCreator // Not used for recording anymore - everyone can record
}) => {
  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const buttonStyle = (isActive, color = '#4b5563') => ({
    backgroundColor: isActive ? color : '#374151',
    color: 'white',
    border: 'none',
    borderRadius: '50%',
    width: '56px',
    height: '56px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    transition: 'all 0.2s ease',
    fontSize: '20px',
    position: 'relative',
    boxShadow: isActive ? `0 4px 12px ${color}40` : '0 2px 8px rgba(0, 0, 0, 0.3)'
  });

  return (
    <div style={{
      position: 'fixed',
      bottom: 0,
      left: 0,
      right: 0,
      height: '72px',
      backgroundColor: '#1a1a1a',
      borderTop: '1px solid #333',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '12px',
      padding: '0 20px',
      zIndex: 1000
    }}>
      {/* Audio */}
      <button
        onClick={toggleAudio}
        style={buttonStyle(isAudioEnabled, '#10b981')}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = 'scale(1.05)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'scale(1)';
        }}
        title={isAudioEnabled ? 'Mute' : 'Unmute'}
      >
        {isAudioEnabled ? <FaMicrophone /> : <FaMicrophoneSlash />}
      </button>

      {/* Video */}
      <button
        onClick={toggleVideo}
        style={buttonStyle(isVideoEnabled, '#3b82f6')}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = 'scale(1.05)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'scale(1)';
        }}
        title={isVideoEnabled ? 'Stop Video' : 'Start Video'}
      >
        {isVideoEnabled ? <FaVideo /> : <FaVideoSlash />}
      </button>

      {/* Screen Share */}
      <button
        onClick={toggleScreenShare}
        style={buttonStyle(isScreenSharing, '#8b5cf6')}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = 'scale(1.05)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'scale(1)';
        }}
        title={isScreenSharing ? 'Stop Sharing' : 'Share Screen'}
      >
        <FaDesktop />
      </button>

      {/* Recording - NOW AVAILABLE FOR EVERYONE! */}
      <button
        onClick={toggleRecording}
        style={{
          ...buttonStyle(isRecording, '#ef4444'),
          width: isRecording ? '120px' : '56px',
          borderRadius: isRecording ? '28px' : '50%',
          gap: isRecording ? '8px' : '0',
          padding: isRecording ? '0 20px' : '0',
          transition: 'all 0.3s ease'
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = 'scale(1.05)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'scale(1)';
        }}
        title={isRecording ? 'Stop Recording' : 'Start Recording'}
      >
        {isRecording ? (
          <>
            <FaStop style={{ fontSize: '16px' }} />
            <span style={{ fontSize: '14px', fontWeight: '600' }}>
              {formatTime(recordingTime)}
            </span>
            <FaCircle 
              style={{ 
                fontSize: '8px',
                animation: 'pulse 1.5s ease-in-out infinite'
              }} 
            />
          </>
        ) : (
          <FaCircle />
        )}
      </button>

      {/* Chat */}
      <button
        onClick={toggleChat}
        style={buttonStyle(isChatOpen, '#f59e0b')}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = 'scale(1.05)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'scale(1)';
        }}
        title="Chat"
      >
        <FaComments />
      </button>

      {/* Participants */}
      <button
        onClick={toggleParticipants}
        style={buttonStyle(isParticipantsOpen, '#6366f1')}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = 'scale(1.05)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'scale(1)';
        }}
        title="Participants"
      >
        <FaUsers />
      </button>

      {/* Leave */}
      <button
        onClick={leaveMeeting}
        style={{
          ...buttonStyle(false, '#dc2626'),
          backgroundColor: '#dc2626'
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = 'scale(1.05)';
          e.currentTarget.style.backgroundColor = '#b91c1c';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'scale(1)';
          e.currentTarget.style.backgroundColor = '#dc2626';
        }}
        title="Leave Meeting"
      >
        <FaPhoneSlash />
      </button>

      <style>
        {`
          @keyframes pulse {
            0%, 100% {
              opacity: 1;
            }
            50% {
              opacity: 0.3;
            }
          }
        `}
      </style>
    </div>
  );
};

export default Controls;