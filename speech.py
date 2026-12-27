"""Local speech worker. One JSON string in, one base64 WAV out."""
import base64
import io
import json
import sys
import wave
from pathlib import Path
from piper_tts import PiperVoice, SynthesisConfig

models = {"lessac":"en_US-lessac-medium", "ryan":"en_US-ryan-medium",
          "alan":"en_GB-alan-medium", "alba":"en_GB-alba-medium"}
current = None
for line in sys.stdin.buffer:
    try:
        request = json.loads(line)
        name = request["voice"]
        if name != current:
            voice = PiperVoice.load(str(Path(sys.argv[1]) / (models[name] + ".onnx")))
            current = name
        config = SynthesisConfig(length_scale=voice.config.length_scale / request["speed"])
        audio = io.BytesIO()
        with wave.open(audio, "wb") as wav:
            voice.synthesize_wav(request["text"], wav, syn_config=config)
        print(base64.b64encode(audio.getvalue()).decode("ascii"), flush=True)
    except Exception:
        print("", flush=True)
