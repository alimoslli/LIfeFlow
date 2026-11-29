# Video critic (free, local part)

Watches a finished cut and reports what a viewer would notice, with timestamps, against the quality bar in the
Marketing Operating Plan (section 7). Run it on every cut before the owner sees it; anything it flags is fixed or
explained first. `scripts/qc.mjs` still checks format, loudness, black and frozen frames.

```
python3 critic/critic.py <final.mp4> \
  --captions projects/<id>/captions.json \
  --expect "app phrase that must be readable|another" \
  --allow "on-screen text we put there|..." \
  --app "public/captures/<profile>/<shot>.mp4|..." \
  --quiet "start-end|..."   # planned overlay flashes or cuts
```

What it checks: shots (cuts), the same faces across shots (OpenCV YuNet + SFace, models in `models/`), flicker and
sudden warps after subtracting camera moves, soft shots, all text on screen (stray text, possible plates or codes, the
expected app phrases readable at phone size), the hook in the first second, and how far each caption's voice stands out
from the background. Output: `report.md`, `report.json`, `flags.jpg` in `--out`.

Not covered yet: spoken words vs captions word for word (needs speech-to-text) and taste (needs a video-native model
such as Gemini, waiting for the API key, and real viewers' numbers).

Needs: `apt-get install -y tesseract-ocr`, `pip install pytesseract`, OpenCV 4.8+.

Face models (not in git; download once into `critic/models/`):
- https://huggingface.co/opencv/face_detection_yunet/resolve/main/face_detection_yunet_2023mar.onnx
- https://huggingface.co/opencv/face_recognition_sface/resolve/main/face_recognition_sface_2021dec.onnx
