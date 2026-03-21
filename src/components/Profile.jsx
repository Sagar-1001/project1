import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

function Profile() {
  const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
  
  const [userData, setUserData] = useState({
    name: '',
    email: '',
    joinDate: '',
    meetingsAttended: 0,
    meetingsCreated: 0
  });
  const [recentMeetings, setRecentMeetings] = useState([]);
  const [upcomingMeetings, setUpcomingMeetings] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    fetchUserData();
  }, []);

  const fetchUserData = async () => {
    const storedUserData = localStorage.getItem('userData');
    const token = localStorage.getItem('token');
    
    console.log('🔍 localStorage userData:', storedUserData);
    console.log('🔍 localStorage token:', token);
    
    if (!storedUserData) {
      navigate('/');
      return;
    }
    
    try {
      const parsedUserData = JSON.parse(storedUserData);
      
      // Get user ID - try different possible fields
      let userId = parsedUserData._id || parsedUserData.id || parsedUserData.userId;
      
      console.log('👤 Parsed user data:', parsedUserData);
      console.log('👤 User ID from localStorage:', userId);
      
      // If we don't have userId, fetch from API
      if (!userId && token) {
        console.log('🔍 Fetching user ID from API...');
        try {
          const response = await fetch(`${API_URL}/api/users/me`, {
            headers: {
              'Authorization': `Bearer ${token}`
            }
          });
          
          if (response.ok) {
            const data = await response.json();
            console.log('✅ User data from API:', data);
            userId = data._id || data.id || data.user?._id || data.user?.id;
            console.log('👤 User ID from API:', userId);
            
            // Update localStorage with the user ID
            const updatedUserData = { 
              ...parsedUserData, 
              _id: userId,
              id: userId 
            };
            localStorage.setItem('userData', JSON.stringify(updatedUserData));
          } else {
            console.error('❌ Failed to fetch user from API:', response.status);
          }
        } catch (err) {
          console.error('❌ Error fetching user from API:', err);
        }
      }
      
      // Set basic user data
      setUserData({
        name: parsedUserData.name || parsedUserData.username || 'User',
        email: parsedUserData.email || 'user@example.com',
        joinDate: parsedUserData.joinDate || new Date().toLocaleDateString(),
        meetingsAttended: 0,
        meetingsCreated: 0
      });

      // If no token, just show basic profile without meeting data
      if (!token) {
        console.log('⚠️ No token found - showing basic profile only');
        setIsLoading(false);
        return;
      }
      
      if (!userId) {
        console.log('⚠️ No userId found - showing basic profile only');
        setIsLoading(false);
        return;
      }

      // Fetch all user meetings from API
      const meetingsResponse = await fetch(`${API_URL}/api/meetings/user/meetings`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (meetingsResponse.ok) {
        const meetingsData = await meetingsResponse.json();
        const allMeetings = meetingsData.meetings || [];
        
        console.log('📊 Total meetings from API:', allMeetings.length);
        console.log('📊 User ID:', userId);
        
        // FIXED: Count meetings CREATED by user
        const createdMeetings = allMeetings.filter(meeting => {
          if (!meeting || !meeting.creator) return false;
          const creatorId = meeting.creator._id || meeting.creator;
          return creatorId.toString() === userId.toString();
        });
        
        console.log('✅ Created meetings:', createdMeetings.length);
        
        // FIXED: Count meetings ATTENDED (user in participants but NOT creator)
        const attendedMeetings = allMeetings.filter(meeting => {
          if (!meeting || !meeting.creator || !meeting.participants) return false;
          
          const creatorId = meeting.creator._id || meeting.creator;
          const isCreator = creatorId.toString() === userId.toString();
          
          // Check if user is in participants array
          const isInParticipants = meeting.participants.some(p => {
            if (!p || !p.userId) return false;
            const participantId = p.userId._id || p.userId;
            return participantId.toString() === userId.toString();
          });
          
          // User attended if they're in participants AND they're NOT the creator
          return isInParticipants && !isCreator;
        });
        
        console.log('✅ Attended meetings:', attendedMeetings.length);
        console.log('📋 Attended meeting details:', attendedMeetings.map(m => ({
          title: m.title,
          creator: m.creator._id || m.creator,
          participants: m.participants.length
        })));
        
        // Get recent meetings (last 5, sorted by date)
        const recent = allMeetings
          .filter(m => m && m.startTime)
          .sort((a, b) => new Date(b.startTime) - new Date(a.startTime))
          .slice(0, 5)
          .map(m => {
            const creatorId = m.creator?._id || m.creator;
            const userIsCreator = creatorId?.toString() === userId.toString();
            
            return {
              id: m._id,
              title: m.title || 'Untitled Meeting',
              date: new Date(m.startTime).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric'
              }),
              time: new Date(m.startTime).toLocaleTimeString('en-US', {
                hour: '2-digit',
                minute: '2-digit'
              }),
              isCreator: userIsCreator,
              roomType: m.roomType || 'public'
            };
          });
        
        setRecentMeetings(recent);
        setUserData(prev => ({
          ...prev,
          meetingsCreated: createdMeetings.length,
          meetingsAttended: attendedMeetings.length
        }));
      }

      // Fetch upcoming scheduled meetings
      const upcomingResponse = await fetch(`${API_URL}/api/meetings/upcoming`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (upcomingResponse.ok) {
        const upcomingData = await upcomingResponse.json();
        const upcoming = (upcomingData.meetings || []).slice(0, 3).map(m => ({
          id: m._id,
          meetingId: m.meetingId,
          title: m.title,
          scheduledAt: m.scheduledAt,
          roomType: m.roomType,
          status: m.status
        }));
        
        setUpcomingMeetings(upcoming);
      }

      setIsLoading(false);
    } catch (err) {
      console.error('Error loading profile data:', err);
      setError('Error loading profile data');
      setIsLoading(false);
    }
  };

  const handleJoinScheduledMeeting = (meetingId) => {
    sessionStorage.setItem('isCreatingMeeting', 'true');
    sessionStorage.setItem('joiningRoomId', meetingId);
    navigate(`/room/${meetingId}`);
  };

  const formatTimeUntil = (scheduledAt) => {
    const now = new Date();
    const scheduled = new Date(scheduledAt);
    const diffMs = scheduled - now;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 0) return 'Started';
    if (diffMins < 60) return `in ${diffMins} min`;
    if (diffHours < 24) return `in ${diffHours} hour${diffHours > 1 ? 's' : ''}`;
    if (diffDays < 7) return `in ${diffDays} day${diffDays > 1 ? 's' : ''}`;
    return scheduled.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-red-500"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen p-6">
        <div className="text-red-500 text-xl">{error}</div>
        <button 
          onClick={() => navigate('/')} 
          className="mt-4 px-4 py-2 bg-red-500 text-white rounded-md hover:bg-red-600 transition-colors"
        >
          Return Home
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen py-12 bg-gray-50">
      <div className="container px-4 mx-auto">
        <div className="max-w-3xl mx-auto bg-white rounded-xl shadow-md overflow-hidden">
          {/* Header with user info */}
          <div className="p-8 bg-gradient-to-r from-red-500 via-purple-500 to-blue-500 text-white">
            <div className="flex flex-col md:flex-row items-center">
              <div className="w-24 h-24 bg-white rounded-full flex items-center justify-center text-3xl font-bold text-red-500 mb-4 md:mb-0 md:mr-6">
                {userData.name.charAt(0).toUpperCase()}
              </div>
              <div>
                <h1 className="text-2xl font-bold">{userData.name}</h1>
                <p className="text-white/80">{userData.email}</p>
                <p className="text-white/60 text-sm mt-1">Member since: {userData.joinDate}</p>
              </div>
            </div>
          </div>
          
          {/* User stats */}
          <div className="p-8">
            <h2 className="text-xl font-semibold mb-4 text-gray-800">Your Activity</h2>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-gray-50 p-6 rounded-lg border border-gray-100">
                <div className="text-4xl font-bold text-red-500 mb-2">{userData.meetingsCreated}</div>
                <div className="text-gray-600">Meetings Created</div>
              </div>
              
              <div className="bg-gray-50 p-6 rounded-lg border border-gray-100">
                <div className="text-4xl font-bold text-blue-500 mb-2">{userData.meetingsAttended}</div>
                <div className="text-gray-600">Meetings Attended</div>
              </div>
            </div>

            {/* Upcoming Scheduled Meetings */}
            {upcomingMeetings.length > 0 && (
              <div className="mt-8">
                <h2 className="text-xl font-semibold mb-4 text-gray-800">Upcoming Scheduled Meetings</h2>
                
                <div className="border rounded-lg overflow-hidden">
                  <div className="divide-y">
                    {upcomingMeetings.map((meeting) => (
                      <div key={meeting.id} className="p-4 hover:bg-gray-50 transition-colors">
                        <div className="flex justify-between items-start">
                          <div className="flex-1">
                            <h3 className="font-medium text-gray-800">{meeting.title}</h3>
                            <p className="text-sm text-gray-500 mt-1">
                              {formatTimeUntil(meeting.scheduledAt)} • {new Date(meeting.scheduledAt).toLocaleString('en-US', {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit'
                              })}
                            </p>
                            <div className="flex items-center gap-2 mt-2">
                              <span className={`px-2 py-1 text-xs rounded-full ${
                                meeting.roomType === 'private' 
                                  ? 'bg-purple-100 text-purple-700' 
                                  : 'bg-blue-100 text-blue-700'
                              }`}>
                                {meeting.roomType === 'private' ? '🔒 Private' : '🌍 Public'}
                              </span>
                              <span className="px-2 py-1 bg-green-100 text-green-800 text-xs rounded-full">
                                Scheduled
                              </span>
                            </div>
                          </div>
                          <button
                            onClick={() => handleJoinScheduledMeeting(meeting.meetingId)}
                            className="ml-4 px-4 py-2 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 transition-colors"
                          >
                            Join
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
            
            {/* Account settings preview */}
            <div className="mt-8">
              <h2 className="text-xl font-semibold mb-4 text-gray-800">Account Settings</h2>
              
              <div className="bg-gray-50 p-6 rounded-lg border border-gray-100">
                <div className="flex justify-between items-center">
                  <div>
                    <h3 className="font-medium text-gray-800">Change Password</h3>
                    <p className="text-sm text-gray-500">Update your password to keep your account secure</p>
                  </div>
                  <button className="px-4 py-2 bg-red-500 text-white rounded-md hover:bg-red-600 transition-colors">
                    Update
                  </button>
                </div>
              </div>
            </div>
            
            {/* Recent activity */}
            <div className="mt-8">
              <h2 className="text-xl font-semibold mb-4 text-gray-800">Recent Meetings</h2>
              
              {recentMeetings.length === 0 ? (
                <div className="border rounded-lg p-8 text-center text-gray-500">
                  <p>No recent meetings yet</p>
                  <button 
                    onClick={() => navigate('/')}
                    className="mt-4 px-6 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 transition-colors"
                  >
                    Create Your First Meeting
                  </button>
                </div>
              ) : (
                <div className="border rounded-lg overflow-hidden">
                  <div className="divide-y">
                    {recentMeetings.map((meeting) => (
                      <div key={meeting.id} className="p-4 flex justify-between items-center hover:bg-gray-50 transition-colors">
                        <div>
                          <h3 className="font-medium text-gray-800">{meeting.title}</h3>
                          <p className="text-sm text-gray-500">{meeting.date} at {meeting.time}</p>
                          <span className={`inline-block mt-1 px-2 py-1 text-xs rounded-full ${
                            meeting.roomType === 'private' 
                              ? 'bg-purple-100 text-purple-700' 
                              : 'bg-blue-100 text-blue-700'
                          }`}>
                            {meeting.roomType === 'private' ? '🔒 Private' : '🌍 Public'}
                          </span>
                        </div>
                        <span className={`px-2 py-1 text-xs rounded-full ${
                          meeting.isCreator 
                            ? 'bg-green-100 text-green-800' 
                            : 'bg-blue-100 text-blue-800'
                        }`}>
                          {meeting.isCreator ? 'Hosted' : 'Joined'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Profile;