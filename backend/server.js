const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());

// In-memory storage for scores (in production, use a database)
let scores = [];

// Load scores from file if it exists
const scoresFile = path.join(__dirname, 'scores.json');
try {
  if (fs.existsSync(scoresFile)) {
    const data = fs.readFileSync(scoresFile, 'utf8');
    scores = JSON.parse(data);
  }
} catch (error) {
  console.log('No existing scores file found, starting fresh');
}

// Save scores to file
const saveScores = () => {
  try {
    fs.writeFileSync(scoresFile, JSON.stringify(scores, null, 2));
  } catch (error) {
    console.error('Error saving scores:', error);
  }
};

// Routes
app.get('/api/scores', (req, res) => {
  // Return top 5 scores
  const topScores = scores
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
  
  res.json(topScores);
});

app.post('/api/scores', (req, res) => {
  const { playerName, score } = req.body;
  
  if (!playerName || typeof score !== 'number') {
    return res.status(400).json({ error: 'Player name and score are required' });
  }
  
  const newScore = {
    id: Date.now(),
    playerName: playerName.trim(),
    score: Math.floor(score),
    date: new Date().toISOString()
  };
  
  scores.push(newScore);
  saveScores();
  
  res.json(newScore);
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'Flappy Bird API is running' });
});

// Start server
app.listen(PORT, () => {
  console.log(' Backend server running on http://localhost:' + PORT);
  console.log(' API endpoints:');
  console.log('   GET  /api/scores - Get top 5 scores');
  console.log('   POST /api/scores - Save new score');
  console.log('   GET  /api/health - Health check');
});
