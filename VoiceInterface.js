import React, { useState, useEffect, useRef } from 'react';
import { Mic, MicOff, Volume2, Languages, Heart, Phone, MessageCircle } from 'lucide-react';
import axios from 'axios';

const VoiceInterface = () => {
  // Existing state
  const [isHindi, setIsHindi] = useState(true);
  const [response, setResponse] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Voice-related state
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [recognition, setRecognition] = useState(null);
  const [isSupported, setIsSupported] = useState(false);
  const [voiceError, setVoiceError] = useState('');

  // TTS state
  const audioRef = useRef(null);
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Initialize Speech Recognition
  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    
    if (SpeechRecognition) {
      setIsSupported(true);
      const recognitionInstance = new SpeechRecognition();
      recognitionInstance.continuous = false;
      recognitionInstance.interimResults = true;
      recognitionInstance.maxAlternatives = 1;
      recognitionInstance.lang = isHindi ? 'hi-IN' : 'en-US';

      recognitionInstance.onresult = (event) => {
        let finalTranscript = '';
        let interimTranscript = '';
        
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalTranscript += transcript;
          } else {
            interimTranscript += transcript;
          }
        }
        setTranscript(finalTranscript || interimTranscript);

        if (finalTranscript) {
          handleVoiceInput(finalTranscript);
        }
      };

      recognitionInstance.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        setVoiceError(`Speech recognition error: ${event.error}`);
        setIsListening(false);

        switch (event.error) {
          case 'no-speech':
            setVoiceError(isHindi ? 'कोई आवाज़ नहीं सुनाई दी।' : 'No speech detected.');
            break;
          case 'audio-capture':
            setVoiceError(isHindi ? 'माइक्रोफ़ोन की अनुमति दें।' : 'Please allow microphone access.');
            break;
          case 'not-allowed':
            setVoiceError(isHindi ? 'माइक्रोफ़ोन की अनुमति आवश्यक है।' : 'Microphone permission required.');
            break;
          default:
            setVoiceError(isHindi ? 'आवाज़ की समस्या।' : 'Voice recognition issue.');
        }
      };

      recognitionInstance.onend = () => setIsListening(false);
      recognitionInstance.onstart = () => {
        setIsListening(true);
        setVoiceError('');
        setTranscript('');
      };

      setRecognition(recognitionInstance);
    } else {
      setIsSupported(false);
      console.warn('Speech Recognition not supported');
    }

    return () => {
      if (recognition) recognition.stop();
    };
  }, [isHindi]);

  useEffect(() => {
    if (recognition) {
      recognition.lang = isHindi ? 'hi-IN' : 'en-US';
    }
  }, [isHindi, recognition]);

  // Start/stop recording
  const startListening = () => {
    if (recognition && isSupported) {
      try {
        setVoiceError('');
        recognition.start();
      } catch (error) {
        console.error('Error starting recognition:', error);
        setVoiceError(isHindi ? 'रिकॉर्डिंग शुरू नहीं हो सकी।' : 'Could not start recording.');
      }
    }
  };
  const stopListening = () => recognition && recognition.stop();

  // 🔊 Murf TTS helper
  const speakOutLoud = async (text) => {
    try {
      setIsSpeaking(true);
      const payload = {
        text,
        voiceId: isHindi ? 'hi-IN-aashi' : 'en-US-natalie',
        speed: -20,
      };
      const resp = await axios.post('http://localhost:5000/api/tts', payload);
      const { audioDataUrl, audioUrl } = resp.data;

      const audio = audioRef.current || new Audio();
      audioRef.current = audio;
      audio.src = audioDataUrl || audioUrl;
      audio.onended = () => setIsSpeaking(false);
      await audio.play();
    } catch (e) {
      console.error('TTS error:', e);
      setIsSpeaking(false);
    }
  };

  // Handle voice input
  const handleVoiceInput = async (voiceText) => {
    setIsLoading(true);
    setResponse('');
    try {
      const res = await axios.post('http://localhost:5000/api/voice', {
        message: voiceText,
        language: isHindi ? 'hindi' : 'english',
      });
      setResponse(res.data.response);

      // 🔊 Speak the reply
      speakOutLoud(res.data.response);

      setTimeout(() => setTranscript(''), 2000);
    } catch (error) {
      console.error('Error processing voice:', error);
      setResponse(isHindi ? 'माफ़ करें, समस्या हुई।' : 'Sorry, there was an issue.');
    } finally {
      setIsLoading(false);
    }
  };

  // Text input fallback
  const handleTextInput = async (message) => {
    setIsLoading(true);
    setResponse('');
    try {
      const res = await axios.post('http://localhost:5000/api/voice', {
        message,
        language: isHindi ? 'hindi' : 'english',
      });
      setResponse(res.data.response);

      // 🔊 Speak the reply
      speakOutLoud(res.data.response);
    } catch (error) {
      console.error('Error:', error);
      setResponse(isHindi ? 'माफ़ करें, समस्या हुई।' : 'Sorry, there was an issue.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-green-50 p-4">
      <div className="max-w-md mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="bg-white rounded-full w-20 h-20 mx-auto mb-4 flex items-center justify-center shadow-lg">
            <Heart className="w-10 h-10 text-red-500" />
          </div>
          <h1 className="text-2xl font-bold text-gray-800 mb-2">
            {isHindi ? 'आपकी स्वास्थ्य सहायिका' : 'Your Health Assistant'}
          </h1>
          <p className="text-gray-600">
            {isHindi ? 'बोलिए, मैं सुन रही हूं' : 'Speak, I am listening'}
          </p>
        </div>

        {/* Language Toggle */}
        <div className="flex justify-center mb-6">
          <button
            onClick={() => setIsHindi(!isHindi)}
            className="flex items-center bg-white px-4 py-2 rounded-full shadow-md hover:shadow-lg transition-shadow"
          >
            <Languages className="w-5 h-5 mr-2 text-blue-500" />
            <span className="font-medium">{isHindi ? 'English' : 'हिंदी'}</span>
          </button>
        </div>

        {/* Voice Section */}
        <div className="bg-white rounded-xl shadow-lg p-6 mb-6">
          {!isSupported && (
            <div className="bg-yellow-100 border border-yellow-400 rounded-lg p-3 mb-4">
              <p className="text-yellow-800 text-sm text-center">
                {isHindi ? 'आवाज़ की सुविधा उपलब्ध नहीं।' : 'Voice recognition not supported.'}
              </p>
            </div>
          )}
          {voiceError && (
            <div className="bg-red-100 border border-red-400 rounded-lg p-3 mb-4">
              <p className="text-red-800 text-sm text-center">{voiceError}</p>
            </div>
          )}
          {transcript && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-4">
              <p className="text-blue-800 text-sm">
                <span className="font-medium">{isHindi ? 'आप: ' : 'You: '}</span>
                {transcript}
              </p>
            </div>
          )}

          {/* Mic button */}
          <div className="text-center mb-6">
            {isSupported && (
              <button
                onClick={isListening ? stopListening : startListening}
                disabled={isLoading}
                className={`w-24 h-24 rounded-full flex items-center justify-center shadow-lg transition-all transform ${
                  isListening
                    ? 'bg-red-500 hover:bg-red-600 animate-pulse'
                    : 'bg-blue-500 hover:bg-blue-600 hover:scale-105'
                } ${isLoading ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                {isListening ? (
                  <MicOff className="w-8 h-8 text-white" />
                ) : (
                  <Mic className="w-8 h-8 text-white" />
                )}
              </button>
            )}
            <p className="text-sm text-gray-600 mt-3">
              {isListening ? (isHindi ? 'सुन रहा हूं...' : 'Listening...') : (isHindi ? 'बोलने के लिए दबाएं' : 'Tap to speak')}
            </p>
          </div>

          {/* Quick Test Buttons */}
          <div className="grid grid-cols-2 gap-3 mb-4">
            <button
              onClick={() => handleTextInput(isHindi ? 'नमस्ते' : 'Hello')}
              disabled={isLoading}
              className="bg-green-100 hover:bg-green-200 text-green-800 py-3 px-4 rounded-lg font-medium"
            >
              {isHindi ? 'नमस्ते' : 'Hello'}
            </button>
            <button
              onClick={() => handleTextInput(isHindi ? 'मदद चाहिए' : 'I need help')}
              disabled={isLoading}
              className="bg-orange-100 hover:bg-orange-200 text-orange-800 py-3 px-4 rounded-lg font-medium"
            >
              {isHindi ? 'मदद' : 'Help'}
            </button>
          </div>
        </div>

        {/* Response Section */}
        {(isLoading || response) && (
          <div className="bg-white rounded-xl shadow-lg p-6">
            <div className="flex items-center mb-3">
              <Volume2 className="w-5 h-5 text-blue-500 mr-2" />
              <h3 className="font-medium text-gray-800">{isHindi ? 'जवाब' : 'Response'}</h3>
            </div>
            {isLoading ? (
              <div className="flex items-center justify-center py-8">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
                <span className="ml-3 text-gray-600">{isHindi ? 'सोच रहा हूं...' : 'Thinking...'}</span>
              </div>
            ) : (
              <div className="bg-gray-50 rounded-lg p-4">
                <p className="text-gray-800 leading-relaxed">{response}</p>
                {/* Replay/Stop controls */}
                <div className="flex gap-3 mt-3">
                  <button
                    onClick={() => response && speakOutLoud(response)}
                    disabled={isSpeaking}
                    className="px-3 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50"
                  >
                    🔊 Replay
                  </button>
                  <button
                    onClick={() => {
                      if (audioRef.current) {
                        audioRef.current.pause();
                        audioRef.current.currentTime = 0;
                      }
                      setIsSpeaking(false);
                    }}
                    className="px-3 py-2 bg-gray-200 rounded-lg"
                  >
                    ⏹ Stop
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Emergency Buttons */}
        <div className="grid grid-cols-2 gap-4 mt-6">
          <button className="bg-red-500 hover:bg-red-600 text-white py-3 px-4 rounded-lg font-medium flex items-center justify-center">
            <Phone className="w-5 h-5 mr-2" />
            {isHindi ? 'इमरजेंसी' : 'Emergency'}
          </button>
          <button className="bg-green-500 hover:bg-green-600 text-white py-3 px-4 rounded-lg font-medium flex items-center justify-center">
            <MessageCircle className="w-5 h-5 mr-2" />
            {isHindi ? 'परिवार को कॉल' : 'Call Family'}
          </button>
        </div>

        <div className="mt-8 text-center text-sm text-gray-600">
          <p>
            {isHindi ? '🎤 माइक बटन दबाएं और बोलें • 🔄 भाषा बदलें' : '🎤 Press mic button and speak • 🔄 Toggle language'}
          </p>
        </div>
      </div>
    </div>
  );
};

export default VoiceInterface;
