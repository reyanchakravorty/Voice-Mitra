const express = require('express');
const cors = require('cors');
const multer = require('multer');
const OpenAI = require('openai');
const axios = require('axios');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

// Initialize OpenAI (optional - will use fallback if no API key)
const openai = process.env.OPENAI_API_KEY ? new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
}) : null;

// Murf API configuration
const MURF_API_KEY = process.env.MURF_API_KEY;
const MURF_BASE_URL = 'https://api.murf.ai/v1';

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Configure multer for handling file uploads (audio)
const storage = multer.memoryStorage();
const upload = multer({ storage: storage });

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    message: 'Elderly Voice Agent Backend is running',
    openaiAvailable: !!openai,
    murfAvailable: !!MURF_API_KEY
  });
});

// Text-based chat endpoint with Murf TTS
app.post('/api/chat', async (req, res) => {
  try {
    const { message, language = 'english', generateAudio = false } = req.body;
    
    if (!message) {
      return res.status(400).json({ 
        error: 'Message is required',
        success: false 
      });
    }

    console.log('Received chat message:', message, 'Language:', language);

    let response;

    // Try OpenAI API first
    if (openai) {
      try {
        const systemPrompt = `You are a helpful health assistant for elderly people. 
        Respond in ${language} language. Keep responses simple, caring, and easy to understand. 
        Focus on health, wellness, medication reminders, and general assistance.
        If the user needs emergency help, advise them to contact emergency services.
        Keep responses under 100 words for better speech synthesis.`;

        const completion = await openai.chat.completions.create({
          model: "gpt-3.5-turbo",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: message }
          ],
          max_tokens: 150,
          temperature: 0.7,
        });

        response = completion.choices[0].message.content;
      } catch (openaiError) {
        console.error('OpenAI API error:', openaiError.message);
        response = getFallbackResponse(message, language);
      }
    } else {
      // Use fallback response
      response = getFallbackResponse(message, language);
    }

    const chatResponse = {
      success: true,
      response: response,
      language: language,
      timestamp: new Date().toISOString()
    };

    // Generate audio with Murf if requested and API key available
    if (generateAudio && MURF_API_KEY) {
      try {
        const audioData = await generateMurfAudio(response, language);
        chatResponse.audioUrl = audioData.audioUrl;
        chatResponse.audioGenerated = true;
      } catch (murfError) {
        console.error('Murf TTS error:', murfError.message);
        chatResponse.audioGenerated = false;
        chatResponse.audioError = 'TTS generation failed';
      }
    }

    res.json(chatResponse);

  } catch (error) {
    console.error('Chat endpoint error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: 'Unable to process your request. Please try again.'
    });
  }
});

// Dedicated TTS endpoint using Murf
app.post('/api/tts', async (req, res) => {
  try {
    const { text, language = 'english', voice } = req.body;
    
    if (!text) {
      return res.status(400).json({
        success: false,
        error: 'Text is required for TTS generation'
      });
    }

    if (!MURF_API_KEY) {
      return res.status(503).json({
        success: false,
        error: 'Murf API key not configured'
      });
    }

    console.log('Generating TTS for:', text.substring(0, 50) + '...');

    const audioData = await generateMurfAudio(text, language, voice);
    
    res.json({
      success: true,
      audioUrl: audioData.audioUrl,
      audioId: audioData.audioId,
      language: language,
      voice: audioData.voice,
      duration: audioData.duration,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('TTS endpoint error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to generate speech',
      message: error.message
    });
  }
});

// Get available Murf voices
app.get('/api/voices', async (req, res) => {
  try {
    if (!MURF_API_KEY) {
      return res.status(503).json({
        success: false,
        error: 'Murf API key not configured'
      });
    }

    const voices = await getMurfVoices();
    res.json({
      success: true,
      voices: voices
    });

  } catch (error) {
    console.error('Voices endpoint error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch voices'
    });
  }
});
// Voice transcription endpoint (placeholder for now)
app.post('/api/transcribe', upload.single('audio'), async (req, res) => {
  try {
    const { language = 'english' } = req.body;
    
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: 'Audio file is required'
      });
    }

    console.log('Received audio file:', req.file.originalname, 'Size:', req.file.size);

    // For now, return a placeholder response
    // In a real implementation, you would use OpenAI's Whisper API or another speech-to-text service
    const transcribedText = "Hello, how are you feeling today?";
    
    res.json({
      success: true,
      transcription: transcribedText,
      language: language,
      audioSize: req.file.size
    });

  } catch (error) {
    console.error('Transcription error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to transcribe audio'
    });
  }
});

// Emergency endpoint
app.post('/api/emergency', (req, res) => {
  const { type = 'general', location } = req.body;
  
  console.log('Emergency alert:', type, location);
  
  // In a real app, this would trigger emergency services or family notifications
  res.json({
    success: true,
    message: 'Emergency alert sent successfully',
    emergencyType: type,
    timestamp: new Date().toISOString()
  });
});

// Fallback response function
function getFallbackResponse(message, language) {
  const lowerMessage = message.toLowerCase();
  
  // English responses
  const englishResponses = {
    greetings: ["hello", "hi", "hey", "good morning", "good evening"],
    health: ["pain", "hurt", "sick", "fever", "headache", "tired"],
    help: ["help", "emergency", "need help", "assistance"],
    medication: ["medicine", "medication", "pills", "tablet"],
    default: "I understand you need assistance. If this is an emergency, please contact emergency services immediately. Otherwise, I'm here to help with your health and wellness questions."
  };

  // Hindi responses
  const hindiResponses = {
    greetings: ["namaste", "namaskar", "hello", "hi"],
    health: ["dard", "bimari", "bukhar", "sir dard", "thakan"],
    help: ["madad", "sahayata", "help"],
    medication: ["dawai", "goli", "medicine"],
    default: "Main samajh gaya ki aapko sahayata chahiye. Yadi yeh emergency hai, to turant emergency services se sampark karein. Warna, main aapke swasthya aur wellness ke sawalon mein madad ke liye yahan hun."
  };

  const responses = language.toLowerCase() === 'hindi' ? hindiResponses : englishResponses;

  // Check for greeting
  if (responses.greetings.some(greeting => lowerMessage.includes(greeting))) {
    return language.toLowerCase() === 'hindi' 
      ? "Namaste! Main aapka swasthya sahayak hun. Aaj aapka tabiyat kaisa hai?"
      : "Hello! I'm your health assistant. How are you feeling today?";
  }

  // Check for health issues
  if (responses.health.some(healthWord => lowerMessage.includes(healthWord))) {
    return language.toLowerCase() === 'hindi'
      ? "Mujhe pata chala ki aap theek nahi feel kar rahe. Kya aap doctor se baat karna chahenge? Emergency mein 102 dial karein."
      : "I understand you're not feeling well. Would you like to speak with a doctor? In case of emergency, please call emergency services.";
  }

  // Check for help
  if (responses.help.some(helpWord => lowerMessage.includes(helpWord))) {
    return language.toLowerCase() === 'hindi'
      ? "Main yahan hun aapki madad karne ke liye. Emergency mein 102 dial karein ya family ko call karein."
      : "I'm here to help you. In case of emergency, call emergency services or contact your family.";
  }

  // Check for medication
  if (responses.medication.some(medWord => lowerMessage.includes(medWord))) {
    return language.toLowerCase() === 'hindi'
      ? "Dawai ke baare mein doctor ya pharmacist se salah lein. Regular dawai lena na bhoolen."
      : "Please consult your doctor or pharmacist about medications. Don't forget to take your regular medicines.";
  }

  return responses.default;
}

// Murf API integration functions
async function generateMurfAudio(text, language = 'english', voiceId = null) {
  if (!MURF_API_KEY) {
    throw new Error('Murf API key not configured');
  }

  try {
    // Select appropriate voice based on language
    const selectedVoice = voiceId || getDefaultVoiceForLanguage(language);
    
    // Step 1: Create a speech project
    const projectResponse = await axios.post(`${MURF_BASE_URL}/speech/generate`, {
      voiceId: selectedVoice,
      text: text,
      format: 'MP3',
      sampleRate: 24000,
      emphasis: {
        speed: 0.9, // Slightly slower for elderly users
        pitch: 0,
        volume: 0
      }
    }, {
      headers: {
        'Authorization': `Bearer ${MURF_API_KEY}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      }
    });

    if (projectResponse.data && projectResponse.data.audioFile) {
      return {
        audioUrl: projectResponse.data.audioFile,
        audioId: projectResponse.data.id || 'generated',
        voice: selectedVoice,
        duration: projectResponse.data.duration || null
      };
    } else {
      throw new Error('Invalid response from Murf API');
    }

  } catch (error) {
    console.error('Murf API Error:', error.response?.data || error.message);
    throw new Error(`TTS generation failed: ${error.response?.data?.message || error.message}`);
  }
}

async function getMurfVoices() {
  if (!MURF_API_KEY) {
    throw new Error('Murf API key not configured');
  }

  try {
    const response = await axios.get(`${MURF_BASE_URL}/voices`, {
      headers: {
        'Authorization': `Bearer ${MURF_API_KEY}`,
        'Accept': 'application/json'
      }
    });

    return response.data.voices || [];
  } catch (error) {
    console.error('Failed to fetch Murf voices:', error.response?.data || error.message);
    throw new Error('Failed to fetch available voices');
  }
}

function getDefaultVoiceForLanguage(language) {
  // Default voice IDs for different languages
  // Replace these with actual Murf voice IDs from your account
  const defaultVoices = {
    'english': "en-IN-alia", // Replace with actual Murf voice ID
    'hindi': 'hi-IN-shweta',  // Replace with actual Murf voice ID
  };

  return defaultVoices[language.toLowerCase()] || defaultVoices['english'];
}

// Error handling middleware
app.use((error, req, res, next) => {
  console.error('Global error handler:', error);
  res.status(500).json({
    success: false,
    error: 'Something went wrong!',
    message: 'Please try again later.'
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    error: 'Endpoint not found'
  });
});

app.listen(PORT, () => {
  console.log(`🚀 Elderly Voice Agent Backend running on port ${PORT}`);
  console.log(`📍 Health check: http://localhost:${PORT}/api/health`);
  console.log(`🤖 OpenAI Available: ${!!openai}`);
  console.log(`🎵 Murf TTS Available: ${!!MURF_API_KEY}`);
});