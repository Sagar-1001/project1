import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import path from 'path';
import { fileURLToPath } from 'url';
import cors from 'cors';
import dotenv from 'dotenv';
import connectDB from './config/db.js';
import userRoutes from './routes/userRoutes.js';
import meetingRoutes from './routes/meetingRoutes.js';
import Meeting from './models/meeting-model.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);

// CORS Configuration
const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:3000',
  'http://localhost:5174',
  process.env.CLIENT_URL,
  'https://vidula-a-vdieo-calling-web-application.onrender.com'
].filter(Boolean);

const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST'],
    credentials: true
  },
  pingTimeout: 60000,
  pingInterval: 25000
});

app.use(cors({
  origin: function (origin, callback) {
    if (!origin) return callback(null, true);
    if (allowedOrigins.indexOf(origin) !== -1) {
      callback(null, true);
    } else {
      console.log('❌ Blocked by CORS:', origin);
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Connect to MongoDB
connectDB()
  .then(() => console.log('✅ MongoDB Atlas connected'))
  .catch(err => console.log('❌ MongoDB connection error:', err));

// API Routes
app.use('/api/users', userRoutes);
app.use('/api/meetings', meetingRoutes);

// ============================================================================
// ROOM MANAGEMENT DATA STRUCTURES
// ============================================================================

const rooms = new Map(); // roomId -> Room object
const userSockets = new Map(); // PeerJS userId -> socket.id
const socketUsers = new Map(); // socket.id -> PeerJS userId
const mongoUserSockets = new Map(); // MongoDB userId -> socket.id (CRITICAL FIX)

// Room structure:
// {
//   roomId: string,
//   roomType: 'public' | 'private',
//   creatorId: string,
//   creatorName: string,
//   participants: Map<userId, ParticipantInfo>,
//   waitingRoom: Array<WaitingUser>,
//   deniedUsers: Set<userId>
// }

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

function createRoom(roomId, creatorId, creatorName, roomType = 'public') {
  const room = {
    roomId,
    roomType,
    creatorId,
    creatorName,
    participants: new Map(),
    waitingRoom: [],
    deniedUsers: new Set()
  };
  rooms.set(roomId, room);
  console.log(`✅ Created ${roomType} room: ${roomId}`);
  return room;
}

function addParticipant(roomId, userId, userName, socketId) {
  const room = rooms.get(roomId);
  if (!room) return false;
  
  const isCreator = room.creatorId === userId;
  
  room.participants.set(userId, {
    userId,
    userName,
    socketId,
    isCreator,
    videoEnabled: true,
    audioEnabled: true,
    isScreenSharing: false,
    joinedAt: Date.now()
  });
  
  userSockets.set(userId, socketId);
  socketUsers.set(socketId, userId);
  
  console.log(`✅ Added ${userName} to room ${roomId} (${room.participants.size} total)`);
  return true;
}

// CRITICAL FIX: New function to map MongoDB user ID to socket
function addMongoUserSocket(mongoUserId, socketId) {
  if (mongoUserId && socketId) {
    mongoUserSockets.set(mongoUserId, socketId);
    mongoUserSockets.set(mongoUserId.toString(), socketId); // Store both ways
    console.log(`🔗 Mapped MongoDB user ${mongoUserId} to socket ${socketId}`);
  }
}

function removeParticipant(socketId) {
  const userId = socketUsers.get(socketId);
  if (!userId) return null;
  
  let roomId = null;
  for (const [rId, room] of rooms.entries()) {
    if (room.participants.has(userId)) {
      roomId = rId;
      room.participants.delete(userId);
      break;
    }
  }
  
  socketUsers.delete(socketId);
  userSockets.delete(userId);
  
  // Also remove from mongoUserSockets if exists
  for (const [mongoId, sid] of mongoUserSockets.entries()) {
    if (sid === socketId) {
      mongoUserSockets.delete(mongoId);
    }
  }
  
  return { userId, roomId };
}

function getRoom(roomId) {
  return rooms.get(roomId);
}

function getRoomParticipantsArray(roomId) {
  const room = rooms.get(roomId);
  if (!room) return [];
  return Array.from(room.participants.values());
}

function cleanupEmptyRoom(roomId) {
  const room = rooms.get(roomId);
  if (room && room.participants.size === 0) {
    rooms.delete(roomId);
    console.log(`🗑️  Deleted empty room: ${roomId}`);
    return true;
  }
  return false;
}

async function getRoomTypeFromDatabase(roomId) {
  try {
    const meeting = await Meeting.findOne({ meetingId: roomId });
    if (meeting) {
      const creatorIdString = meeting.creator.toString();
      
      console.log(`📋 Found scheduled meeting in DB:`);
      console.log(`   Title: ${meeting.title}`);
      console.log(`   Type: ${meeting.roomType}`);
      console.log(`   Creator ObjectId: ${meeting.creator}`);
      console.log(`   Creator String: ${creatorIdString}`);
      
      return {
        roomType: meeting.roomType || 'public',
        creatorId: creatorIdString,
        title: meeting.title
      };
    }
    console.log(`📋 No scheduled meeting found in DB for: ${roomId}`);
    return null;
  } catch (error) {
    console.error('❌ Error fetching meeting from DB:', error);
    return null;
  }
}

// ============================================================================
// SOCKET.IO EVENT HANDLERS
// ============================================================================

io.on('connection', (socket) => {
  console.log(`\n🔌 Socket connected: ${socket.id}`);
  
  // -------------------------------------------------------------------------
  // REQUEST TO JOIN ROOM
  // -------------------------------------------------------------------------
  socket.on('request-join-room', async (roomId, userId, userName) => {
    console.log(`\n📥 JOIN REQUEST: ${userName} (${userId}) → Room ${roomId}`);
    
    let room = getRoom(roomId);
    
    if (!room) {
      const dbMeeting = await getRoomTypeFromDatabase(roomId);
      
      if (dbMeeting) {
        console.log(`  ✅ Found scheduled meeting - creating room as ${dbMeeting.roomType}`);
        console.log(`  👤 Creator ID from DB: ${dbMeeting.creatorId}`);
        console.log(`  👤 Current user ID: ${userId}`);
        room = createRoom(roomId, dbMeeting.creatorId, userName, dbMeeting.roomType);
      } else {
        console.log(`  ✅ No scheduled meeting - will auto-approve`);
        socket.emit('join-approved', roomId);
        return;
      }
    }
    
    if (room.deniedUsers.has(userId)) {
      console.log(`  ❌ User was previously denied`);
      socket.emit('join-denied', 'You were previously denied access to this room');
      return;
    }
    
    const isCreator = room.creatorId === userId || 
                      room.creatorId.toString() === userId || 
                      room.creatorId === userId.toString() ||
                      room.creatorId.toString() === userId.toString();
    
    console.log(`  🔍 Creator check:`);
    console.log(`     Room creator: ${room.creatorId} (${typeof room.creatorId})`);
    console.log(`     Current user: ${userId} (${typeof userId})`);
    console.log(`     Is creator: ${isCreator}`);
    
    if (isCreator) {
      console.log(`  ✅ User is creator - auto-approving`);
      socket.emit('join-approved', roomId);
      return;
    }
    
    if (room.roomType === 'public') {
      console.log(`  ✅ Public room - auto-approving`);
      socket.emit('join-approved', roomId);
      return;
    }
    
    console.log(`  ⏳ Private room - adding to waiting room`);
    
    const alreadyWaiting = room.waitingRoom.find(u => u.userId === userId);
    if (alreadyWaiting) {
      console.log(`  ⚠️  Already in waiting room`);
      socket.emit('waiting-for-approval', `Waiting for the host to let you in...`);
      return;
    }
    
    const waitingUser = {
      userId,
      userName,
      socketId: socket.id,
      requestedAt: Date.now()
    };
    room.waitingRoom.push(waitingUser);
    
    socket.emit('waiting-for-approval', `Waiting for the host to let you in...`);
    
    // CRITICAL FIX: Try multiple ways to find creator socket
    let creatorSocketId = userSockets.get(room.creatorId);
    
    if (!creatorSocketId) {
      creatorSocketId = userSockets.get(room.creatorId.toString());
    }
    
    if (!creatorSocketId) {
      creatorSocketId = mongoUserSockets.get(room.creatorId);
    }
    
    if (!creatorSocketId && typeof room.creatorId === 'string') {
      creatorSocketId = mongoUserSockets.get(room.creatorId.toString());
    }
    
    console.log(`  🔍 Looking for creator socket:`);
    console.log(`     Creator ID: ${room.creatorId}`);
    console.log(`     Found socket: ${creatorSocketId || 'NOT FOUND'}`);
    console.log(`     PeerJS sockets available:`, Array.from(userSockets.keys()));
    console.log(`     MongoDB sockets available:`, Array.from(mongoUserSockets.keys()));
    
    if (creatorSocketId) {
      console.log(`  ✅ Notifying creator at socket: ${creatorSocketId}`);
      io.to(creatorSocketId).emit('join-request', waitingUser);
      io.to(creatorSocketId).emit('waiting-room-updated', room.waitingRoom);
    } else {
      console.log(`  ❌ Creator socket not found - cannot notify`);
    }
    
    console.log(`  ✅ Added to waiting room (${room.waitingRoom.length} waiting)`);
  });
  
  // -------------------------------------------------------------------------
  // APPROVE JOIN REQUEST
  // -------------------------------------------------------------------------
  socket.on('approve-join', (roomId, userId) => {
    console.log(`\n✅ APPROVE: ${userId} → Room ${roomId}`);
    
    const room = getRoom(roomId);
    if (!room) {
      console.log(`  ❌ Room not found`);
      return;
    }
    
    const waitingUser = room.waitingRoom.find(u => u.userId === userId);
    if (!waitingUser) {
      console.log(`  ❌ User not in waiting room`);
      return;
    }
    
    room.waitingRoom = room.waitingRoom.filter(u => u.userId !== userId);
    
    io.to(waitingUser.socketId).emit('join-approved', roomId);
    
    const creatorSocketId = userSockets.get(room.creatorId) || mongoUserSockets.get(room.creatorId);
    if (creatorSocketId) {
      io.to(creatorSocketId).emit('waiting-room-updated', room.waitingRoom);
    }
    
    console.log(`  ✅ Approved - ${room.waitingRoom.length} still waiting`);
  });
  
  // -------------------------------------------------------------------------
  // DENY JOIN REQUEST
  // -------------------------------------------------------------------------
  socket.on('deny-join', (roomId, userId) => {
    console.log(`\n❌ DENY: ${userId} → Room ${roomId}`);
    
    const room = getRoom(roomId);
    if (!room) return;
    
    const waitingUser = room.waitingRoom.find(u => u.userId === userId);
    if (!waitingUser) return;
    
    room.waitingRoom = room.waitingRoom.filter(u => u.userId !== userId);
    room.deniedUsers.add(userId);
    
    io.to(waitingUser.socketId).emit('join-denied', 'The host denied your request to join');
    
    const creatorSocketId = userSockets.get(room.creatorId) || mongoUserSockets.get(room.creatorId);
    if (creatorSocketId) {
      io.to(creatorSocketId).emit('waiting-room-updated', room.waitingRoom);
    }
    
    console.log(`  ✅ Denied - ${room.waitingRoom.length} still waiting`);
  });
  
  // -------------------------------------------------------------------------
  // JOIN ROOM (After Approval)
  // -------------------------------------------------------------------------
  socket.on('join-room', async (roomId, userId, userName, roomType = 'public') => {
    console.log(`\n🏠 JOIN ROOM: ${userName} (${userId}) → Room ${roomId}`);
    console.log(`  📋 roomType parameter received: ${roomType}`);
    
    socket.join(roomId);
    
    let room = getRoom(roomId);
    let isNewRoom = false;
    let dbMeeting = null;
    
    if (!room) {
      dbMeeting = await getRoomTypeFromDatabase(roomId);
      
      if (dbMeeting) {
        console.log(`  ✅ Creating room from scheduled meeting - Type: ${dbMeeting.roomType}`);
        room = createRoom(roomId, dbMeeting.creatorId, userName, dbMeeting.roomType);
      } else {
        console.log(`  ✅ Creating new instant meeting - Type: ${roomType}`);
        // FIXED: For instant meetings, use PeerJS ID as creator since we don't have MongoDB ID yet
        room = createRoom(roomId, userId, userName, roomType);
      }
      isNewRoom = true;
    } else {
      // Room exists, fetch from DB to get MongoDB creator ID
      dbMeeting = await getRoomTypeFromDatabase(roomId);
    }
    
    console.log(`  🔍 Room details after creation/retrieval:`);
    console.log(`     Room Type: ${room.roomType}`);
    console.log(`     Creator ID: ${room.creatorId}`);
    console.log(`     Current User ID: ${userId}`);
    console.log(`     Is New Room: ${isNewRoom}`);
    if (dbMeeting) {
      console.log(`     MongoDB Creator ID: ${dbMeeting.creatorId}`);
    }
    
    // FIXED: Check if creator using multiple methods
    const isCreator = room.creatorId === userId || 
                      room.creatorId.toString() === userId ||
                      room.creatorId === userId.toString() ||
                      room.creatorId.toString() === userId.toString();
    
    console.log(`  👤 Is creator: ${isCreator}`);
    
    addParticipant(roomId, userId, userName, socket.id);
    
    // CRITICAL FIX: Always map MongoDB creator ID to socket when DB meeting exists
    if (dbMeeting && dbMeeting.creatorId) {
      addMongoUserSocket(dbMeeting.creatorId, socket.id);
      userSockets.set(dbMeeting.creatorId, socket.id);
      console.log(`  🗺️ Mapped MongoDB creator ID (${dbMeeting.creatorId}) to socket`);
    } else if (isNewRoom && room.creatorId) {
      addMongoUserSocket(room.creatorId, socket.id);
      console.log(`  🗺️ Mapped creator ID to socket`);
    }
    
    socket.emit('creator-status', isCreator);
    
    const allParticipants = getRoomParticipantsArray(roomId);
    const existingParticipants = allParticipants.filter(p => p.userId !== userId);
    
    console.log(`  👥 Room has ${allParticipants.length} participants`);
    console.log(`  🔒 Room type: ${room.roomType}`);
    
    socket.emit('all-participants', allParticipants);
    
    socket.to(roomId).emit('user-joined', {
      userId,
      userName,
      isCreator,
      videoEnabled: true,
      audioEnabled: true
    });
    
    existingParticipants.forEach(participant => {
      console.log(`  📞 Telling ${participant.userName} to call ${userName}`);
      io.to(participant.socketId).emit('call-user', {
        targetUserId: userId,
        targetUserName: userName
      });
    });
    
    console.log(`  ✅ ${userName} successfully joined ${room.roomType} room`);
  });
  
  // -------------------------------------------------------------------------
  // GET WAITING ROOM LIST
  // -------------------------------------------------------------------------
  socket.on('get-waiting-room', (roomId) => {
    const room = getRoom(roomId);
    if (room) {
      socket.emit('waiting-room-updated', room.waitingRoom);
    }
  });
  
  // -------------------------------------------------------------------------
  // MEDIA CONTROLS
  // -------------------------------------------------------------------------
  socket.on('toggle-video', (roomId, userId, enabled) => {
    const room = getRoom(roomId);
    if (room && room.participants.has(userId)) {
      const participant = room.participants.get(userId);
      participant.videoEnabled = enabled;
      socket.to(roomId).emit('participant-video-toggle', userId, enabled);
    }
  });
  
  socket.on('toggle-audio', (roomId, userId, enabled) => {
    const room = getRoom(roomId);
    if (room && room.participants.has(userId)) {
      const participant = room.participants.get(userId);
      participant.audioEnabled = enabled;
      socket.to(roomId).emit('participant-audio-toggle', userId, enabled);
    }
  });
  
  socket.on('start-screen-share', (roomId, userId) => {
    const room = getRoom(roomId);
    if (room && room.participants.has(userId)) {
      const participant = room.participants.get(userId);
      participant.isScreenSharing = true;
      socket.to(roomId).emit('participant-screen-share', userId, true);
    }
  });
  
  socket.on('stop-screen-share', (roomId, userId) => {
    const room = getRoom(roomId);
    if (room && room.participants.has(userId)) {
      const participant = room.participants.get(userId);
      participant.isScreenSharing = false;
      socket.to(roomId).emit('participant-screen-share', userId, false);
    }
  });
  
  // -------------------------------------------------------------------------
  // CHAT MESSAGES
  // -------------------------------------------------------------------------
  socket.on('send-message', (roomId, message, userId, userName) => {
    const room = getRoom(roomId);
    if (!room) return;
    
    const isCreator = room.creatorId === userId || room.creatorId.toString() === userId;
    
    io.to(roomId).emit('receive-message', {
      message,
      userId,
      userName,
      isCreator,
      timestamp: Date.now()
    });
  });
  
  // -------------------------------------------------------------------------
  // ADMIN CONTROLS (HOST ONLY)
  // -------------------------------------------------------------------------
  socket.on('admin-toggle-audio', (roomId, targetUserId, enable) => {
    console.log(`\n👑 ADMIN AUDIO CONTROL: ${targetUserId} → ${enable ? 'unmute' : 'mute'}`);
    
    const room = getRoom(roomId);
    if (!room) {
      console.log('  ❌ Room not found');
      return;
    }
    
    // Find target user's socket
    let targetSocketId = userSockets.get(targetUserId);
    
    console.log(`  🔍 Looking for user socket:`);
    console.log(`     Target User ID: ${targetUserId}`);
    console.log(`     Found socket: ${targetSocketId || 'NOT FOUND'}`);
    
    if (targetSocketId) {
      console.log(`  ✅ Sending admin-force-audio to socket: ${targetSocketId}`);
      io.to(targetSocketId).emit('admin-force-audio', enable);
      
      // Also update participant state
      const participant = room.participants.get(targetUserId);
      if (participant) {
        participant.audioEnabled = enable;
      }
      
      // FIXED: Notify ALL participants including host
      io.to(roomId).emit('participant-audio-toggle', targetUserId, enable);
    } else {
      console.log(`  ❌ Target user socket not found`);
    }
  });
  
  socket.on('admin-toggle-video', (roomId, targetUserId, enable) => {
    console.log(`\n👑 ADMIN VIDEO CONTROL: ${targetUserId} → ${enable ? 'enable' : 'disable'}`);
    
    const room = getRoom(roomId);
    if (!room) {
      console.log('  ❌ Room not found');
      return;
    }
    
    // Find target user's socket
    let targetSocketId = userSockets.get(targetUserId);
    
    console.log(`  🔍 Looking for user socket:`);
    console.log(`     Target User ID: ${targetUserId}`);
    console.log(`     Found socket: ${targetSocketId || 'NOT FOUND'}`);
    
    if (targetSocketId) {
      console.log(`  ✅ Sending admin-force-video to socket: ${targetSocketId}`);
      io.to(targetSocketId).emit('admin-force-video', enable);
      
      // Also update participant state
      const participant = room.participants.get(targetUserId);
      if (participant) {
        participant.videoEnabled = enable;
      }
      
      // FIXED: Notify ALL participants including host
      io.to(roomId).emit('participant-video-toggle', targetUserId, enable);
    } else {
      console.log(`  ❌ Target user socket not found`);
    }
  });
  
  // Lock/Unlock Audio - Prevents user from turning on microphone
  socket.on('admin-lock-audio', (roomId, targetUserId) => {
    console.log(`\n🔒 ADMIN LOCK AUDIO: ${targetUserId}`);
    
    const room = getRoom(roomId);
    if (!room) {
      console.log('  ❌ Room not found');
      return;
    }
    
    let targetSocketId = userSockets.get(targetUserId);
    
    if (targetSocketId) {
      console.log(`  ✅ Locking audio for user`);
      io.to(targetSocketId).emit('admin-lock-audio');
      
      // Turn off audio immediately
      io.to(targetSocketId).emit('admin-force-audio', false);
      
      // Update participant state
      const participant = room.participants.get(targetUserId);
      if (participant) {
        participant.audioEnabled = false;
        participant.audioLocked = true;
      }
      
      // Notify all participants
      io.to(roomId).emit('participant-audio-toggle', targetUserId, false);
    } else {
      console.log(`  ❌ Target user socket not found`);
    }
  });
  
  socket.on('admin-unlock-audio', (roomId, targetUserId) => {
    console.log(`\n🔓 ADMIN UNLOCK AUDIO: ${targetUserId}`);
    
    const room = getRoom(roomId);
    if (!room) {
      console.log('  ❌ Room not found');
      return;
    }
    
    let targetSocketId = userSockets.get(targetUserId);
    
    if (targetSocketId) {
      console.log(`  ✅ Unlocking audio for user`);
      io.to(targetSocketId).emit('admin-unlock-audio');
      
      // Update participant state
      const participant = room.participants.get(targetUserId);
      if (participant) {
        participant.audioLocked = false;
      }
    } else {
      console.log(`  ❌ Target user socket not found`);
    }
  });
  
  // Lock/Unlock Video - Prevents user from turning on camera
  socket.on('admin-lock-video', (roomId, targetUserId) => {
    console.log(`\n🔒 ADMIN LOCK VIDEO: ${targetUserId}`);
    
    const room = getRoom(roomId);
    if (!room) {
      console.log('  ❌ Room not found');
      return;
    }
    
    let targetSocketId = userSockets.get(targetUserId);
    
    if (targetSocketId) {
      console.log(`  ✅ Locking video for user`);
      io.to(targetSocketId).emit('admin-lock-video');
      
      // Turn off video immediately
      io.to(targetSocketId).emit('admin-force-video', false);
      
      // Update participant state
      const participant = room.participants.get(targetUserId);
      if (participant) {
        participant.videoEnabled = false;
        participant.videoLocked = true;
      }
      
      // Notify all participants
      io.to(roomId).emit('participant-video-toggle', targetUserId, false);
    } else {
      console.log(`  ❌ Target user socket not found`);
    }
  });
  
  socket.on('admin-unlock-video', (roomId, targetUserId) => {
    console.log(`\n🔓 ADMIN UNLOCK VIDEO: ${targetUserId}`);
    
    const room = getRoom(roomId);
    if (!room) {
      console.log('  ❌ Room not found');
      return;
    }
    
    let targetSocketId = userSockets.get(targetUserId);
    
    if (targetSocketId) {
      console.log(`  ✅ Unlocking video for user`);
      io.to(targetSocketId).emit('admin-unlock-video');
      
      // Update participant state
      const participant = room.participants.get(targetUserId);
      if (participant) {
        participant.videoLocked = false;
      }
    } else {
      console.log(`  ❌ Target user socket not found`);
    }
  });
  
  socket.on('admin-kick-participant', (roomId, targetUserId) => {
    console.log(`\n👑 ADMIN KICK: ${targetUserId} from room ${roomId}`);
    
    const room = getRoom(roomId);
    if (!room) {
      console.log('  ❌ Room not found');
      return;
    }
    
    // Find target user's socket
    let targetSocketId = userSockets.get(targetUserId);
    
    console.log(`  🔍 Looking for user socket:`);
    console.log(`     Target User ID: ${targetUserId}`);
    console.log(`     Found socket: ${targetSocketId || 'NOT FOUND'}`);
    
    if (targetSocketId) {
      console.log(`  ✅ Kicking user from room`);
      
      // Remove from participants
      room.participants.delete(targetUserId);
      
      // Send kick event to target user
      io.to(targetSocketId).emit('kicked-from-room', 'You have been removed from the meeting by the host');
      
      // Notify all other participants
      socket.to(roomId).emit('user-left', targetUserId);
      io.to(roomId).emit('all-participants', getRoomParticipantsArray(roomId));
      
      // Remove socket mappings
      userSockets.delete(targetUserId);
      socketUsers.delete(targetSocketId);
      
      console.log(`  ✅ User kicked successfully`);
    } else {
      console.log(`  ❌ Target user socket not found`);
    }
  });
  
  // -------------------------------------------------------------------------
  // DISCONNECT
  // -------------------------------------------------------------------------
  socket.on('disconnect', () => {
    console.log(`\n🔌 Socket disconnected: ${socket.id}`);
    
    const result = removeParticipant(socket.id);
    
    if (result && result.roomId) {
      const { userId, roomId } = result;
      const room = getRoom(roomId);
      
      console.log(`  👤 User ${userId} left room ${roomId}`);
      
      socket.to(roomId).emit('user-left', userId);
      
      if (room) {
        io.to(roomId).emit('all-participants', getRoomParticipantsArray(roomId));
      }
      
      cleanupEmptyRoom(roomId);
    }
  });
  
  // -------------------------------------------------------------------------
  // ERROR HANDLING
  // -------------------------------------------------------------------------
  socket.on('error', (error) => {
    console.error(`❌ Socket error on ${socket.id}:`, error);
  });
});

// ============================================================================
// SERVER STARTUP
// ============================================================================

if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '../dist')));
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, '../dist/index.html'));
  });
}

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`🚀 Server Status: RUNNING`);
  console.log(`📡 Port: ${PORT}`);
  console.log(`🌐 Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`✅ CORS Origins:`, allowedOrigins.length);
  allowedOrigins.forEach(origin => console.log(`   - ${origin}`));
  console.log(`${'='.repeat(60)}\n`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('\n⚠️  SIGTERM received, closing server...');
  server.close(() => {
    console.log('✅ Server closed');
    process.exit(0);
  });
});