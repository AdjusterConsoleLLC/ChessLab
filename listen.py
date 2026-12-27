"""Transcribe short 16 kHz mono utterances in memory."""
import base64
import json
import sys
import numpy as np
from faster_whisper import WhisperModel

model = WhisperModel(sys.argv[1], device="cpu", compute_type="int8",
                     cpu_threads=4, local_files_only=True)
for line in sys.stdin.buffer:
    try:
        samples = np.frombuffer(base64.b64decode(line), dtype="<i2").astype(np.float32) / 32768
        segments, _ = model.transcribe(samples, language="en", beam_size=3,
            condition_on_previous_text=False, vad_filter=True,
            vad_parameters={"min_silence_duration_ms": 650, "threshold": 0.38})
        text = " ".join(s.text.strip() for s in segments if s.avg_logprob > -1.1)
        print(json.dumps({"text": text[:500]}), flush=True)
    except Exception:
        print("{}", flush=True)
