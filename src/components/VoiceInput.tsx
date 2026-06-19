import { useEffect, useRef, useState } from 'react';
import { transcribeAudio } from '../lib/audio';

interface VoiceInputProps {
  sideLabel: string;
  panelTone: 'propaganda' | 'hater';
  value: string;
  onChange: (value: string) => void;
}

function normalizeTranscript(baseText: string, incoming: string) {
  const trimmedBase = baseText.trim();
  const trimmedIncoming = incoming.trim();

  if (!trimmedBase) {
    return trimmedIncoming;
  }

  if (!trimmedIncoming) {
    return trimmedBase;
  }

  return `${trimmedBase}\n${trimmedIncoming}`;
}

function getSupportedMimeType() {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }

  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
  return candidates.find((candidate) => MediaRecorder.isTypeSupported(candidate)) ?? '';
}

export function VoiceInput({ sideLabel, panelTone, value, onChange }: VoiceInputProps) {
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const valueRef = useRef(value);
  const [isSupported, setIsSupported] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [voiceError, setVoiceError] = useState('');

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  useEffect(() => {
    setIsSupported(Boolean(window.MediaRecorder && navigator.mediaDevices?.getUserMedia));
  }, []);

  function cleanupStream() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    mediaRecorderRef.current = null;
    chunksRef.current = [];
  }

  useEffect(() => {
    return () => {
      cleanupStream();
    };
  }, []);

  async function transcribeRecording(recordedBlob: Blob) {
    setIsTranscribing(true);

    try {
      const transcript = await transcribeAudio(recordedBlob);
      const nextValue = normalizeTranscript(valueRef.current, transcript);
      valueRef.current = nextValue;
      onChange(nextValue);
      setVoiceError('');
    } catch (error) {
      setVoiceError(error instanceof Error ? error.message : 'Speech-to-text failed. Keep typing if needed.');
    } finally {
      setIsTranscribing(false);
    }
  }

  async function startRecording() {
    if (isRecording || isTranscribing) {
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = getSupportedMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);

      chunksRef.current = [];
      streamRef.current = stream;
      mediaRecorderRef.current = recorder;
      setVoiceError('');

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        setVoiceError('Recording failed. Keep typing if needed.');
        setIsRecording(false);
        cleanupStream();
      };

      recorder.onstop = async () => {
        const recordedBlob = new Blob(chunksRef.current, {
          type: recorder.mimeType || mimeType || 'audio/webm'
        });

        setIsRecording(false);
        cleanupStream();

        if (recordedBlob.size === 0) {
          setVoiceError('No audio was captured. Try recording again or type instead.');
          return;
        }

        await transcribeRecording(recordedBlob);
      };

      recorder.start();
      setIsRecording(true);
    } catch (error) {
      cleanupStream();
      setIsRecording(false);
      setVoiceError(
        error instanceof Error
          ? `Microphone access failed: ${error.message}. Keep typing if needed.`
          : 'Microphone access failed. Keep typing if needed.'
      );
    }
  }

  function stopRecording() {
    if (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') {
      return;
    }

    mediaRecorderRef.current.stop();
  }

  function clearTranscript() {
    setVoiceError('');
    valueRef.current = '';
    onChange('');
  }

  return (
    <div className={`voice-input ${panelTone}`}>
      <div className="voice-input__header">
        <div>
          <span className="eyebrow">{sideLabel}</span>
          <h3>{panelTone === 'propaganda' ? 'Make the take sound brilliant' : 'Tear the take apart'}</h3>
        </div>
        <div className="voice-input__actions">
          <button className="primary-button" type="button" onClick={startRecording} disabled={!isSupported || isRecording || isTranscribing}>
            {isRecording ? 'Recording...' : isTranscribing ? 'Transcribing...' : 'Start Recording'}
          </button>
          <button className="ghost-button" type="button" onClick={stopRecording} disabled={!isRecording}>
            Stop Recording
          </button>
          <button className="ghost-button" type="button" onClick={clearTranscript} disabled={isRecording || isTranscribing}>
            Clear
          </button>
        </div>
      </div>

      {!isSupported && <p className="panel-warning">Microphone recording is not supported in this browser. Use text instead.</p>}
      {isRecording && <p className="panel-info">Recording audio now. Press stop when the statement is done.</p>}
      {isTranscribing && <p className="panel-info">Transcribing the statement into text...</p>}
      {voiceError && <p className="panel-warning">{voiceError}</p>}

      <label className="transcript-label">
        Transcript
        <textarea
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Record a statement or type the argument here."
          rows={8}
        />
      </label>
    </div>
  );
}
