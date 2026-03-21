import { useState } from 'react';

const Participants = ({ 
  participants, 
  currentUserId, 
  isRoomCreator,
  onToggleParticipantAudio,
  onToggleParticipantVideo,
  onLockParticipantAudio,
  onUnlockParticipantAudio,
  onLockParticipantVideo,
  onUnlockParticipantVideo,
  onKickParticipant
}) => {
  const [openMenuUserId, setOpenMenuUserId] = useState(null);

  const participantList = Object.values(participants).filter(p => p.userId !== currentUserId);
  const totalCount = participantList.length + 1;

  const toggleMenu = (userId) => {
    setOpenMenuUserId(openMenuUserId === userId ? null : userId);
  };

  const handleAction = (action, userId) => {
    action(userId);
    setOpenMenuUserId(null);
  };

  // Gradient colors for avatars
  const gradients = [
    'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
    'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)',
    'linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)',
    'linear-gradient(135deg, #fa709a 0%, #fee140 100%)',
    'linear-gradient(135deg, #30cfd0 0%, #330867 100%)',
    'linear-gradient(135deg, #a8edea 0%, #fed6e3 100%)',
    'linear-gradient(135deg, #ff9a9e 0%, #fecfef 100%)',
  ];

  const getGradient = (index) => gradients[index % gradients.length];

  return (
    <div 
      style={{
        position: 'fixed',
        right: 0,
        top: 0,
        bottom: 72,
        width: '320px',
        backgroundColor: '#0f0f0f',
        borderLeft: '1px solid #2a2a2a',
        color: 'white',
        display: 'flex',
        flexDirection: 'column',
        zIndex: 1000,
        boxShadow: '-4px 0 24px rgba(0, 0, 0, 0.5)'
      }}
    >
      {/* Header */}
      <div style={{ 
        padding: '20px 20px 16px 20px',
        borderBottom: '1px solid #2a2a2a',
        background: 'linear-gradient(180deg, #1a1a1a 0%, #0f0f0f 100%)'
      }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '8px'
        }}>
          <h3 style={{
            margin: 0,
            fontSize: '18px',
            fontWeight: '600',
            background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            backgroundClip: 'text'
          }}>
            Participants
          </h3>
          <div style={{
            backgroundColor: '#667eea',
            color: 'white',
            borderRadius: '12px',
            padding: '4px 12px',
            fontSize: '13px',
            fontWeight: '600',
            boxShadow: '0 2px 8px rgba(102, 126, 234, 0.3)'
          }}>
            {totalCount}
          </div>
        </div>
        <p style={{
          margin: 0,
          fontSize: '13px',
          color: '#888',
          fontWeight: '400'
        }}>
          {totalCount === 1 ? 'Only you in this meeting' : `${totalCount} people in this meeting`}
        </p>
      </div>

      {/* Participants List */}
      <div style={{ 
        flex: 1, 
        overflowY: 'auto',
        padding: '12px',
        background: '#0f0f0f'
      }}>
        {/* Current User */}
        <div style={{
          padding: '16px',
          marginBottom: '12px',
          backgroundColor: '#1a1a1a',
          borderRadius: '16px',
          display: 'flex',
          alignItems: 'center',
          gap: '14px',
          border: '2px solid #667eea',
          boxShadow: '0 4px 16px rgba(102, 126, 234, 0.2)',
          transition: 'all 0.3s ease',
          position: 'relative',
          overflow: 'hidden'
        }}>
          {/* Shine effect */}
          <div style={{
            position: 'absolute',
            top: 0,
            left: '-100%',
            width: '100%',
            height: '100%',
            background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.05), transparent)',
            animation: 'shine 3s infinite'
          }} />
          
          <div style={{
            width: '48px',
            height: '48px',
            borderRadius: '50%',
            background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: '700',
            fontSize: '18px',
            boxShadow: '0 4px 12px rgba(102, 126, 234, 0.4)',
            position: 'relative',
            zIndex: 1
          }}>
            {participants[currentUserId]?.userName?.charAt(0).toUpperCase() || 'Y'}
          </div>
          
          <div style={{ flex: 1, position: 'relative', zIndex: 1 }}>
            <div style={{ 
              fontWeight: '600',
              fontSize: '15px',
              marginBottom: '4px',
              color: '#fff'
            }}>
              {participants[currentUserId]?.userName || 'You'} (You)
            </div>
            {isRoomCreator && (
              <div style={{ 
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '12px', 
                color: '#fbbf24',
                backgroundColor: 'rgba(251, 191, 36, 0.15)',
                padding: '4px 10px',
                borderRadius: '8px',
                fontWeight: '600'
              }}>
                <span>👑</span>
                <span>Host</span>
              </div>
            )}
          </div>
        </div>

        {/* Other Participants */}
        {participantList.map((participant, index) => (
          <div 
            key={participant.userId}
            style={{
              padding: '14px',
              marginBottom: '10px',
              backgroundColor: '#1a1a1a',
              borderRadius: '14px',
              position: 'relative',
              border: '1px solid #2a2a2a',
              transition: 'all 0.3s ease',
              cursor: 'default'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = '#222';
              e.currentTarget.style.borderColor = '#333';
              e.currentTarget.style.transform = 'translateY(-2px)';
              e.currentTarget.style.boxShadow = '0 6px 16px rgba(0, 0, 0, 0.3)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = '#1a1a1a';
              e.currentTarget.style.borderColor = '#2a2a2a';
              e.currentTarget.style.transform = 'translateY(0)';
              e.currentTarget.style.boxShadow = 'none';
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{
                width: '44px',
                height: '44px',
                borderRadius: '50%',
                background: getGradient(index + 1),
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: '700',
                fontSize: '16px',
                boxShadow: '0 3px 10px rgba(0, 0, 0, 0.3)',
                flexShrink: 0
              }}>
                {participant.userName?.charAt(0).toUpperCase()}
              </div>
              
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ 
                  fontWeight: '600', 
                  marginBottom: '6px',
                  fontSize: '14px',
                  color: '#fff',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap'
                }}>
                  {participant.userName}
                </div>
                
                {/* Status Icons */}
                <div style={{ 
                  display: 'flex', 
                  gap: '10px',
                  alignItems: 'center'
                }}>
                  {/* Audio Status */}
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '4px 8px',
                    borderRadius: '8px',
                    backgroundColor: participant.audioEnabled ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                    border: `1px solid ${participant.audioEnabled ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
                    fontSize: '11px',
                    fontWeight: '600'
                  }}>
                    <span style={{ fontSize: '13px' }}>
                      {participant.audioEnabled ? '🎤' : '🔇'}
                    </span>
                    <span style={{ color: participant.audioEnabled ? '#10b981' : '#ef4444' }}>
                      {participant.audioEnabled ? 'On' : 'Off'}
                    </span>
                  </div>
                  
                  {/* Video Status */}
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '4px 8px',
                    borderRadius: '8px',
                    backgroundColor: participant.videoEnabled ? 'rgba(59, 130, 246, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                    border: `1px solid ${participant.videoEnabled ? 'rgba(59, 130, 246, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
                    fontSize: '11px',
                    fontWeight: '600'
                  }}>
                    <span style={{ fontSize: '13px' }}>
                      {participant.videoEnabled ? '📹' : '📹'}
                    </span>
                    <span style={{ color: participant.videoEnabled ? '#3b82f6' : '#ef4444' }}>
                      {participant.videoEnabled ? 'On' : 'Off'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Host Controls - 3 Dot Menu */}
              {isRoomCreator && (
                <div style={{ position: 'relative', marginLeft: '4px' }}>
                  <button
                    onClick={() => toggleMenu(participant.userId)}
                    style={{
                      background: openMenuUserId === participant.userId ? '#333' : 'transparent',
                      border: 'none',
                      color: '#9ca3af',
                      cursor: 'pointer',
                      padding: '8px',
                      fontSize: '20px',
                      lineHeight: '1',
                      borderRadius: '8px',
                      transition: 'all 0.2s ease',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: '36px',
                      height: '36px'
                    }}
                    onMouseEnter={(e) => {
                      e.target.style.backgroundColor = '#333';
                      e.target.style.color = '#fff';
                    }}
                    onMouseLeave={(e) => {
                      if (openMenuUserId !== participant.userId) {
                        e.target.style.backgroundColor = 'transparent';
                        e.target.style.color = '#9ca3af';
                      }
                    }}
                    title="More options"
                  >
                    ⋮
                  </button>

                  {/* Dropdown Menu */}
                  {openMenuUserId === participant.userId && (
                    <>
                      {/* Backdrop */}
                      <div
                        onClick={() => setOpenMenuUserId(null)}
                        style={{
                          position: 'fixed',
                          top: 0,
                          left: 0,
                          right: 0,
                          bottom: 0,
                          zIndex: 998
                        }}
                      />
                      
                      <div style={{
                        position: 'absolute',
                        right: '0',
                        top: '100%',
                        marginTop: '8px',
                        backgroundColor: '#1f1f1f',
                        borderRadius: '12px',
                        boxShadow: '0 8px 32px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,0.1)',
                        minWidth: '220px',
                        zIndex: 999,
                        overflow: 'hidden',
                        border: '1px solid #333',
                        animation: 'slideDown 0.2s ease'
                      }}>
                        <style>
                          {`
                            @keyframes slideDown {
                              from {
                                opacity: 0;
                                transform: translateY(-10px);
                              }
                              to {
                                opacity: 1;
                                transform: translateY(0);
                              }
                            }
                            @keyframes shine {
                              0% { left: -100%; }
                              50%, 100% { left: 100%; }
                            }
                          `}
                        </style>
                        
                        {/* Audio Controls Section */}
                        <div style={{ padding: '8px 0' }}>
                          <div style={{
                            padding: '6px 16px',
                            fontSize: '11px',
                            fontWeight: '700',
                            color: '#666',
                            textTransform: 'uppercase',
                            letterSpacing: '0.5px'
                          }}>
                            Microphone
                          </div>
                          
                          <button
                            onClick={() => handleAction(() => onToggleParticipantAudio(participant.userId, false), participant.userId)}
                            style={{
                              width: '100%',
                              padding: '12px 16px',
                              background: 'transparent',
                              border: 'none',
                              color: '#fff',
                              cursor: 'pointer',
                              textAlign: 'left',
                              fontSize: '14px',
                              transition: 'all 0.2s ease',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '10px',
                              fontWeight: '500'
                            }}
                            onMouseEnter={(e) => {
                              e.target.style.backgroundColor = '#2a2a2a';
                              e.target.style.paddingLeft = '20px';
                            }}
                            onMouseLeave={(e) => {
                              e.target.style.backgroundColor = 'transparent';
                              e.target.style.paddingLeft = '16px';
                            }}
                          >
                            <span style={{ fontSize: '16px' }}>🔇</span>
                            <span>Turn Off Mic</span>
                          </button>

                          <button
                            onClick={() => handleAction(onLockParticipantAudio, participant.userId)}
                            style={{
                              width: '100%',
                              padding: '12px 16px',
                              background: 'transparent',
                              border: 'none',
                              color: '#fbbf24',
                              cursor: 'pointer',
                              textAlign: 'left',
                              fontSize: '14px',
                              transition: 'all 0.2s ease',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '10px',
                              fontWeight: '500'
                            }}
                            onMouseEnter={(e) => {
                              e.target.style.backgroundColor = 'rgba(251, 191, 36, 0.15)';
                              e.target.style.paddingLeft = '20px';
                            }}
                            onMouseLeave={(e) => {
                              e.target.style.backgroundColor = 'transparent';
                              e.target.style.paddingLeft = '16px';
                            }}
                          >
                            <span style={{ fontSize: '16px' }}>🔒</span>
                            <span>Lock Mic</span>
                          </button>

                          <button
                            onClick={() => handleAction(onUnlockParticipantAudio, participant.userId)}
                            style={{
                              width: '100%',
                              padding: '12px 16px',
                              background: 'transparent',
                              border: 'none',
                              color: '#10b981',
                              cursor: 'pointer',
                              textAlign: 'left',
                              fontSize: '14px',
                              transition: 'all 0.2s ease',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '10px',
                              fontWeight: '500'
                            }}
                            onMouseEnter={(e) => {
                              e.target.style.backgroundColor = 'rgba(16, 185, 129, 0.15)';
                              e.target.style.paddingLeft = '20px';
                            }}
                            onMouseLeave={(e) => {
                              e.target.style.backgroundColor = 'transparent';
                              e.target.style.paddingLeft = '16px';
                            }}
                          >
                            <span style={{ fontSize: '16px' }}>🔓</span>
                            <span>Unlock Mic</span>
                          </button>
                        </div>

                        <div style={{
                          height: '1px',
                          backgroundColor: '#2a2a2a',
                          margin: '4px 0'
                        }} />

                        {/* Video Controls Section */}
                        <div style={{ padding: '8px 0' }}>
                          <div style={{
                            padding: '6px 16px',
                            fontSize: '11px',
                            fontWeight: '700',
                            color: '#666',
                            textTransform: 'uppercase',
                            letterSpacing: '0.5px'
                          }}>
                            Camera
                          </div>
                          
                          <button
                            onClick={() => handleAction(() => onToggleParticipantVideo(participant.userId, false), participant.userId)}
                            style={{
                              width: '100%',
                              padding: '12px 16px',
                              background: 'transparent',
                              border: 'none',
                              color: '#fff',
                              cursor: 'pointer',
                              textAlign: 'left',
                              fontSize: '14px',
                              transition: 'all 0.2s ease',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '10px',
                              fontWeight: '500'
                            }}
                            onMouseEnter={(e) => {
                              e.target.style.backgroundColor = '#2a2a2a';
                              e.target.style.paddingLeft = '20px';
                            }}
                            onMouseLeave={(e) => {
                              e.target.style.backgroundColor = 'transparent';
                              e.target.style.paddingLeft = '16px';
                            }}
                          >
                            <span style={{ fontSize: '16px' }}>📹</span>
                            <span>Turn Off Camera</span>
                          </button>

                          <button
                            onClick={() => handleAction(onLockParticipantVideo, participant.userId)}
                            style={{
                              width: '100%',
                              padding: '12px 16px',
                              background: 'transparent',
                              border: 'none',
                              color: '#fbbf24',
                              cursor: 'pointer',
                              textAlign: 'left',
                              fontSize: '14px',
                              transition: 'all 0.2s ease',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '10px',
                              fontWeight: '500'
                            }}
                            onMouseEnter={(e) => {
                              e.target.style.backgroundColor = 'rgba(251, 191, 36, 0.15)';
                              e.target.style.paddingLeft = '20px';
                            }}
                            onMouseLeave={(e) => {
                              e.target.style.backgroundColor = 'transparent';
                              e.target.style.paddingLeft = '16px';
                            }}
                          >
                            <span style={{ fontSize: '16px' }}>🔒</span>
                            <span>Lock Camera</span>
                          </button>

                          <button
                            onClick={() => handleAction(onUnlockParticipantVideo, participant.userId)}
                            style={{
                              width: '100%',
                              padding: '12px 16px',
                              background: 'transparent',
                              border: 'none',
                              color: '#10b981',
                              cursor: 'pointer',
                              textAlign: 'left',
                              fontSize: '14px',
                              transition: 'all 0.2s ease',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '10px',
                              fontWeight: '500'
                            }}
                            onMouseEnter={(e) => {
                              e.target.style.backgroundColor = 'rgba(16, 185, 129, 0.15)';
                              e.target.style.paddingLeft = '20px';
                            }}
                            onMouseLeave={(e) => {
                              e.target.style.backgroundColor = 'transparent';
                              e.target.style.paddingLeft = '16px';
                            }}
                          >
                            <span style={{ fontSize: '16px' }}>🔓</span>
                            <span>Unlock Camera</span>
                          </button>
                        </div>

                        <div style={{
                          height: '1px',
                          backgroundColor: '#2a2a2a',
                          margin: '4px 0'
                        }} />

                        {/* Danger Zone */}
                        <div style={{ padding: '8px 0' }}>
                          <button
                            onClick={() => handleAction(onKickParticipant, participant.userId)}
                            style={{
                              width: '100%',
                              padding: '12px 16px',
                              background: 'transparent',
                              border: 'none',
                              color: '#ef4444',
                              cursor: 'pointer',
                              textAlign: 'left',
                              fontSize: '14px',
                              fontWeight: '600',
                              transition: 'all 0.2s ease',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '10px'
                            }}
                            onMouseEnter={(e) => {
                              e.target.style.backgroundColor = 'rgba(239, 68, 68, 0.15)';
                              e.target.style.paddingLeft = '20px';
                            }}
                            onMouseLeave={(e) => {
                              e.target.style.backgroundColor = 'transparent';
                              e.target.style.paddingLeft = '16px';
                            }}
                          >
                            <span style={{ fontSize: '16px' }}>❌</span>
                            <span>Remove from Meeting</span>
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}

        {participantList.length === 0 && (
          <div style={{
            textAlign: 'center',
            padding: '48px 24px',
            color: '#666'
          }}>
            <div style={{
              fontSize: '48px',
              marginBottom: '16px',
              opacity: 0.5
            }}>
              👥
            </div>
            <p style={{
              margin: 0,
              fontSize: '15px',
              fontWeight: '500',
              color: '#888'
            }}>
              No other participants yet
            </p>
            <p style={{
              margin: '8px 0 0 0',
              fontSize: '13px',
              color: '#666'
            }}>
              Share the room code to invite others
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default Participants;