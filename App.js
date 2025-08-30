import React, { useState, useRef, useEffect } from 'react';
import './App.css';

function App() {
  const [isRecording, setIsRecording] = useState(false);
  const [language, setLanguage] = useState('english');
  const [response, setResponse] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [backendStatus, setBackendStatus] = useState('checking');
  const [audioUrl, setAudioUrl] = useState('');
  const [useMurfTTS, setUseMurfTTS] = useState(true); // Prefer Murf TTS
  const [availableVoices, setAvailableVoices] = useState([]);
  const [selectedVoice, setSelectedVoice] = useState('');
  
  const mediaRecorder = useRef(null);
  const audioChunks = useRef([]);

  // Check backend connection on component mount
  useEffect(() => {
    checkBackendHealth();
    fetchAvailableVoices();
  }, []);

  const checkBackendHealth = async () => {
    try {
      const response = await fetch('/api/health');
      const data = await response.json();
      setBackendStatus(data.status === 'ok' ? 'connected' : 'error');
      setUseMurfTTS(data.murfAvailable || false);
      console.log('Backend status:', data);
    } catch (error) {
      console.error('Backend health check failed:', error);
      setBackendStatus('error');
    }
  };

  const fetchAvailableVoices = async () => {
    try {
      const response = await fetch('/api/voices');
      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          setAvailableVoices(data.voices);
          // Set default voice for current language
          const defaultVoice = data.voices.find(v => 
            v.language.toLowerCase().includes(language.toLowerCase())
          );
          if (defaultVoice) {
            setSelectedVoice(defaultVoice.id);
          }
        }
      }
    } catch (error) {
      console.log('Could not fetch Murf voices:', error);
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorder.current = new MediaRecorder(stream);
      audioChunks.current = [];

      mediaRecorder.current.ondataavailable = (event) => {
        audioChunks.current.push(event.data);
      };

      mediaRecorder.current.onstop = async () => {
        const audioBlob = new Blob(audioChunks.current, { type: 'audio/wav' });
        const audioUrl = URL.createObjectURL(audioBlob);
        setAudioUrl(audioUrl);
        
        // For now, simulate transcription
        handleVoiceInput("Hello, how are you today?");
        
        // Stop all tracks to free up the microphone
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.current.start();
      setIsRecording(true);
      setResponse('Listening...');
    } catch (error) {
      console.error('Error starting recording:', error);
      setResponse('Microphone access denied. Please enable microphone permissions.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorder.current && isRecording) {
      mediaRecorder.current.stop();
      setIsRecording(false);
      setResponse('Processing...');
    }
  };

  const handleVoiceInput = async (transcribedText) => {
    setIsLoading(true);
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: transcribedText,
          language: language,
          generateAudio: useMurfTTS // Request audio generation if Murf is available
        }),
      });

      const data = await response.json();
      
      if (data.success) {
        setResponse(data.response);
        
        // If Murf audio was generated, use it; otherwise use Web Speech
        if (data.audioUrl && data.audioGenerated) {
          const audio = new Audio(data.audioUrl);
          audio.play().catch(error => {
            console.error('Error playing generated audio:', error);
            fallbackToWebSpeech(data.response);
          });
        } else {
          // Use Web Speech API as fallback or primary method
          speakResponse(data.response);
        }
      } else {
        setResponse(data.message || 'Sorry, I could not process your request.');
      }
    } catch (error) {
      console.error('Error sending voice input:', error);
      setResponse('Connection error. Please check your internet connection and try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleQuickPhrase = async (phrase) => {
    setIsLoading(true);
    setResponse('Processing...');
    await handleVoiceInput(phrase);
  };

  const speakResponse = async (text) => {
    // Try Murf TTS first if available
    if (useMurfTTS) {
      try {
        const response = await fetch('/api/tts', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            text: text,
            language: language,
            voice: selectedVoice
          }),
        });

        const data = await response.json();
        
        if (data.success && data.audioUrl) {
          // Play the generated audio
          const audio = new Audio(data.audioUrl);
          audio.play().catch(error => {
            console.error('Error playing Murf audio:', error);
            fallbackToWebSpeech(text);
          });
          return;
        }
      } catch (error) {
        console.error('Murf TTS error:', error);
      }
    }
    
    // Fallback to Web Speech API
    fallbackToWebSpeech(text);
  };

  const fallbackToWebSpeech = (text) => {
    if ('speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = language === 'hindi' ? 'hi-IN' : 'en-US';
      utterance.rate = 0.8; // Slower speech for elderly users
      utterance.pitch = 1;
      window.speechSynthesis.speak(utterance);
    }
  };

  const stopSpeaking = () => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  };

  const replayResponse = () => {
    if (response && response !== 'Listening...' && response !== 'Processing...') {
      speakResponse(response);
    }
  };

  const handleEmergency = async () => {
    setIsLoading(true);
    try {
      const response = await fetch('/api/emergency', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          type: 'general',
          location: 'unknown'
        }),
      });

      const data = await response.json();
      
      if (data.success) {
        setResponse('Emergency alert sent. Please contact emergency services if needed.');
        speakResponse('Emergency alert sent. Please contact emergency services if needed.');
      } else {
        setResponse('Emergency alert failed. Please call emergency services directly.');
      }
    } catch (error) {
      console.error('Emergency alert error:', error);
      setResponse('Please call emergency services directly at your local emergency number.');
      speakResponse('Please call emergency services directly.');
    } finally {
      setIsLoading(false);
    }
  };

  const callFamily = () => {
    setResponse('Please use your phone to call family members. Emergency contact information should be kept nearby.');
    speakResponse('Please use your phone to call family members.');
  };

  const toggleLanguage = () => {
    const newLanguage = language === 'english' ? 'hindi' : 'english';
    setLanguage(newLanguage);
    const message = newLanguage === 'hindi' 
      ? 'भाषा हिंदी में बदली गई' 
      : 'Language changed to English';
    setResponse(message);
    speakResponse(message);
  };

  return (
    <div className="App">
      <header className="app-header">
        <h1>🎧Voice Mitra👴🏻</h1>
        <div className="status-indicator">
          <span className={`status ${backendStatus}`}>
            {backendStatus === 'connected' && '🟢 Connected'}
            {backendStatus === 'error' && '🔴 Connection Error'}
            {backendStatus === 'checking' && '🟡 Connecting...'}
          </span>
        </div>
      </header>

      <main className="main-content">
        {/* Voice Recording Section */}
        <section className="voice-section">
          <button
            className={`mic-button ${isRecording ? 'recording' : ''}`}
            onClick={isRecording ? stopRecording : startRecording}
            disabled={isLoading || backendStatus === 'error'}
          >
            {isRecording ? '🔴 Stop' : '🎤 Speak'}
          </button>
          <p className="mic-instruction">
            {isRecording ? 'Recording... Click stop when done' : 'Click to start speaking'}
          </p>
        </section>

        {/* Quick Phrases */}
        <section className="quick-phrases">
          <h3>Quick Phrases:</h3>
          <div className="phrase-buttons">
            <button 
              onClick={() => handleQuickPhrase('Hello')}
              disabled={isLoading}
              className="phrase-btn"
            >
              👋 {language === 'hindi' ? 'नमस्ते' : 'Hello'}
            </button>
            <button 
              onClick={() => handleQuickPhrase('I need help')}
              disabled={isLoading}
              className="phrase-btn"
            >
              🆘 {language === 'hindi' ? 'मुझे मदद चाहिए' : 'Help'}
            </button>
            <button 
              onClick={() => handleQuickPhrase('How are my medications?')}
              disabled={isLoading}
              className="phrase-btn"
            >
              💊 {language === 'hindi' ? 'दवाई' : 'Medicine'}
            </button>
          </div>
        </section>

        {/* TTS Settings (show if Murf is available) */}
        {useMurfTTS && (
          <section className="tts-settings">
            <h3>🎵 Voice Settings:</h3>
            <div className="voice-controls">
              <label>
                Voice Quality: 
                <select 
                  value={useMurfTTS ? 'murf' : 'browser'}
                  onChange={(e) => setUseMurfTTS(e.target.value === 'murf')}
                  disabled={isLoading}
                  className="voice-select"
                >
                  <option value="murf">High Quality (Murf)</option>
                  <option value="browser">Browser Default</option>
                </select>
              </label>
              {availableVoices.length > 0 && (
                <label>
                  Voice: 
                  <select 
                    value={selectedVoice}
                    onChange={(e) => setSelectedVoice(e.target.value)}
                    disabled={isLoading || !useMurfTTS}
                    className="voice-select"
                  >
                    {availableVoices
                      .filter(voice => voice.language.toLowerCase().includes(language))
                      .map(voice => (
                        <option key={voice.id} value={voice.id}>
                          {voice.name} ({voice.gender})
                        </option>
                      ))
                    }
                  </select>
                </label>
              )}
            </div>
          </section>
        )}

        {/* Language Toggle */}
        <section className="language-section">
          <button 
            onClick={toggleLanguage}
            className="language-toggle"
            disabled={isLoading}
          >
            🌐 {language === 'english' ? 'हिंदी' : 'English'}
          </button>
        </section>

        {/* Response Section */}
        <section className="response-section">
          <h3>Response:</h3>
          <div className={`response-box ${isLoading ? 'loading' : ''}`}>
            {isLoading ? (
              <div className="loading-spinner">
                <span>🔄 Processing...</span>
              </div>
            ) : (
              <p>{response || 'Ready to help! Click the microphone or use quick phrases.'}</p>
            )}
          </div>
        </section>

        {/* Action Buttons */}
        <section className="action-buttons">
          <button 
            onClick={replayResponse}
            disabled={!response || isLoading || response.includes('...')}
            className="action-btn replay"
          >
            🔊 Replay
          </button>
          <button 
            onClick={stopSpeaking}
            className="action-btn stop"
          >
            ⏹️ Stop
          </button>
          <button 
            onClick={handleEmergency}
            disabled={isLoading}
            className="action-btn emergency"
          >
            🚨 Emergency
          </button>
          <button 
            onClick={callFamily}
            disabled={isLoading}
            className="action-btn family"
          >
            📞 Call Family
          </button>
        </section>

        {/* Debug Info (remove in production) */}
        {process.env.NODE_ENV === 'development' && (
          <section className="debug-info">
            <details>
              <summary>Debug Info</summary>
              <p>Backend Status: {backendStatus}</p>
              <p>Language: {language}</p>
              <p>Recording: {isRecording ? 'Yes' : 'No'}</p>
              <p>Loading: {isLoading ? 'Yes' : 'No'}</p>
              <p>Murf TTS: {useMurfTTS ? 'Enabled' : 'Disabled'}</p>
              <p>Available Voices: {availableVoices.length}</p>
            </details>
          </section>
        )}
      </main>
    </div>
  );
}

export default App;