const http = require('http');
const app = require('./app');
const connectDB = require('./config/db');
const { initSocket } = require('./sockets/socket');
const { startPublishScheduler } = require('./jobs/publishScheduler');

const PORT = process.env.PORT || 5000;

const server = http.createServer(app);
initSocket(server);

// Connect to database and start scheduler
connectDB().then(() => {
  startPublishScheduler();
});

server.listen(PORT, () => {
  console.log(
    `Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`
  );
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
  console.error(`Unhandled Rejection: ${err.message}`);
  // Close server & exit process
  server.close(() => {
    process.exit(1);
  });
});
