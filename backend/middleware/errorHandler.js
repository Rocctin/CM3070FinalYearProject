const errorHandler = (err, req, res, next) => {
  console.error('Error:', err.message);
  
  // Default error
  let status = 500;
  let message = 'Something went wrong!';

  // SQLite constraint errors
  if (err.message.includes('UNIQUE constraint failed')) {
    status = 400;
    message = 'A record with this value already exists.';
  }

  // Send error response
  res.status(status).json({
    error: message,
    ...(process.env.NODE_ENV === 'development' && { details: err.message })
  });
};

module.exports = errorHandler;
