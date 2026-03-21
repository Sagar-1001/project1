import React, { useEffect, useRef } from 'react';
import { FaTimes, FaPaperPlane } from 'react-icons/fa';

const Chat = ({ messages, sendMessage, currentUserId, onClose }) => {
  const messagesEndRef = useRef(null);
  
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const input = e.target.elements.messageInput;
    const message = input.value.trim();
    if (message) {
      sendMessage(message);
      input.value = '';
    }
  };

  return (
    <div style={{
      width: '100%',
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      backgroundColor: '#0f0f0f',
      color: 'white',
      position: 'relative'
    }}>
      {/* Header */}
      <div style={{
        padding: '20px 20px 16px 20px',
        borderBottom: '1px solid #2a2a2a',
        background: 'linear-gradient(180deg, #1a1a1a 0%, #0f0f0f 100%)',
        position: 'relative',
        zIndex: 10
      }}>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <div>
            <h3 style={{
              margin: 0,
              fontSize: '18px',
              fontWeight: '600',
              background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              backgroundClip: 'text',
              marginBottom: '4px'
            }}>
              Chat
            </h3>
            <p style={{
              margin: 0,
              fontSize: '12px',
              color: '#888'
            }}>
              {messages.length === 0 ? 'No messages yet' : `${messages.length} message${messages.length !== 1 ? 's' : ''}`}
            </p>
          </div>
          
          <button
            onClick={onClose}
            style={{
              backgroundColor: '#2a2a2a',
              color: '#fff',
              border: '1px solid #3a3a3a',
              borderRadius: '10px',
              width: '36px',
              height: '36px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              fontSize: '14px'
            }}
            onMouseEnter={(e) => {
              e.target.style.backgroundColor = '#ef4444';
              e.target.style.borderColor = '#ef4444';
              e.target.style.transform = 'scale(1.05)';
            }}
            onMouseLeave={(e) => {
              e.target.style.backgroundColor = '#2a2a2a';
              e.target.style.borderColor = '#3a3a3a';
              e.target.style.transform = 'scale(1)';
            }}
          >
            <FaTimes />
          </button>
        </div>
      </div>

      {/* Messages Area */}
      <div style={{
        flex: 1,
        overflowY: 'auto',
        padding: '20px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        scrollBehavior: 'smooth'
      }}>
        {messages.length === 0 ? (
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100%',
            color: '#666',
            textAlign: 'center',
            padding: '20px'
          }}>
            <div style={{
              width: '80px',
              height: '80px',
              borderRadius: '50%',
              background: 'linear-gradient(135deg, rgba(102, 126, 234, 0.2) 0%, rgba(118, 75, 162, 0.2) 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '36px',
              marginBottom: '20px',
              border: '2px solid #2a2a2a'
            }}>
              💬
            </div>
            <p style={{
              margin: '0 0 8px 0',
              fontSize: '16px',
              fontWeight: '600',
              color: '#888'
            }}>
              No messages yet
            </p>
            <p style={{
              margin: 0,
              fontSize: '13px',
              color: '#666',
              lineHeight: '1.6'
            }}>
              Messages sent here are only visible<br />to people in this meeting
            </p>
          </div>
        ) : (
          <>
            {messages.map((msg, index) => {
              const isOwnMessage = msg.userId === currentUserId;
              const showAvatar = index === 0 || messages[index - 1].userId !== msg.userId;
              const showTimestamp = index === messages.length - 1 || 
                                   messages[index + 1].userId !== msg.userId ||
                                   (new Date(messages[index + 1].timestamp) - new Date(msg.timestamp)) > 60000;
              
              return (
                <div
                  key={msg.id}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: isOwnMessage ? 'flex-end' : 'flex-start',
                    animation: 'slideIn 0.3s ease',
                    maxWidth: '85%',
                    alignSelf: isOwnMessage ? 'flex-end' : 'flex-start'
                  }}
                >
                  {/* Sender Name (only for other users and first message in group) */}
                  {!isOwnMessage && showAvatar && (
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      marginBottom: '6px',
                      paddingLeft: '4px'
                    }}>
                      <div style={{
                        width: '24px',
                        height: '24px',
                        borderRadius: '50%',
                        background: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '11px',
                        fontWeight: '700',
                        color: 'white',
                        flexShrink: 0
                      }}>
                        {msg.userName?.charAt(0).toUpperCase()}
                      </div>
                      <span style={{
                        fontSize: '13px',
                        fontWeight: '600',
                        color: '#b0b0b0'
                      }}>
                        {msg.userName}
                      </span>
                    </div>
                  )}

                  {/* Message Bubble */}
                  <div style={{
                    backgroundColor: isOwnMessage ? '#667eea' : '#2a2a2a',
                    padding: '12px 16px',
                    borderRadius: isOwnMessage 
                      ? '18px 18px 4px 18px'
                      : '18px 18px 18px 4px',
                    maxWidth: '100%',
                    wordWrap: 'break-word',
                    wordBreak: 'break-word',
                    boxShadow: isOwnMessage 
                      ? '0 2px 8px rgba(102, 126, 234, 0.3)'
                      : '0 2px 8px rgba(0, 0, 0, 0.2)',
                    border: isOwnMessage ? 'none' : '1px solid #3a3a3a',
                    position: 'relative'
                  }}>
                    <div style={{
                      fontSize: '14px',
                      lineHeight: '1.5',
                      color: 'white',
                      whiteSpace: 'pre-wrap'
                    }}>
                      {msg.message}
                    </div>
                  </div>

                  {/* Timestamp (shown on last message in group) */}
                  {showTimestamp && (
                    <div style={{
                      fontSize: '11px',
                      color: '#666',
                      marginTop: '4px',
                      paddingLeft: isOwnMessage ? '0' : '4px',
                      paddingRight: isOwnMessage ? '4px' : '0'
                    }}>
                      {new Date(msg.timestamp).toLocaleTimeString([], { 
                        hour: '2-digit', 
                        minute: '2-digit' 
                      })}
                    </div>
                  )}
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </>
        )}
      </div>

      {/* Input Area */}
      <div style={{
        padding: '16px 20px 20px 20px',
        borderTop: '1px solid #2a2a2a',
        backgroundColor: '#1a1a1a',
        position: 'relative',
        zIndex: 10
      }}>
        <form onSubmit={handleSubmit} style={{ position: 'relative' }}>
          <div style={{
            position: 'relative',
            display: 'flex',
            gap: '10px',
            alignItems: 'center'
          }}>
            <input
              name="messageInput"
              type="text"
              placeholder="Type a message..."
              autoComplete="off"
              style={{
                flex: 1,
                backgroundColor: '#2a2a2a',
                color: 'white',
                border: '1px solid #3a3a3a',
                borderRadius: '12px',
                padding: '12px 16px',
                outline: 'none',
                fontSize: '14px',
                transition: 'all 0.2s ease',
                fontFamily: 'inherit'
              }}
              onFocus={(e) => {
                e.target.style.borderColor = '#667eea';
                e.target.style.backgroundColor = '#1f1f1f';
                e.target.style.boxShadow = '0 0 0 3px rgba(102, 126, 234, 0.1)';
              }}
              onBlur={(e) => {
                e.target.style.borderColor = '#3a3a3a';
                e.target.style.backgroundColor = '#2a2a2a';
                e.target.style.boxShadow = 'none';
              }}
            />
            
            <button
              type="submit"
              style={{
                backgroundColor: '#667eea',
                color: 'white',
                border: 'none',
                borderRadius: '12px',
                width: '48px',
                height: '48px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                fontSize: '16px',
                flexShrink: 0,
                boxShadow: '0 4px 12px rgba(102, 126, 234, 0.3)'
              }}
              onMouseEnter={(e) => {
                e.target.style.backgroundColor = '#5568d3';
                e.target.style.transform = 'scale(1.05)';
                e.target.style.boxShadow = '0 6px 16px rgba(102, 126, 234, 0.4)';
              }}
              onMouseLeave={(e) => {
                e.target.style.backgroundColor = '#667eea';
                e.target.style.transform = 'scale(1)';
                e.target.style.boxShadow = '0 4px 12px rgba(102, 126, 234, 0.3)';
              }}
              onMouseDown={(e) => {
                e.target.style.transform = 'scale(0.95)';
              }}
              onMouseUp={(e) => {
                e.target.style.transform = 'scale(1.05)';
              }}
            >
              <FaPaperPlane />
            </button>
          </div>
        </form>
        
        <style>
          {`
            @keyframes slideIn {
              from {
                opacity: 0;
                transform: translateY(10px);
              }
              to {
                opacity: 1;
                transform: translateY(0);
              }
            }
            
            /* Custom scrollbar */
            div::-webkit-scrollbar {
              width: 6px;
            }
            
            div::-webkit-scrollbar-track {
              background: transparent;
            }
            
            div::-webkit-scrollbar-thumb {
              background: #3a3a3a;
              border-radius: 3px;
            }
            
            div::-webkit-scrollbar-thumb:hover {
              background: #4a4a4a;
            }
          `}
        </style>
      </div>
    </div>
  );
};

export default Chat;