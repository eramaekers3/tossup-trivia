# Car mode voice

Michael is `am_michael` from [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), an open-source voice model (Apache 2.0).
Every line is recorded ahead of time, so phones only play audio files.

- `script.py` lists everything the voice says and fixes tricky pronunciations
- `record.py` records whatever is missing
- `pack.py` joins the clips into `src/voice/michael`

To record again after changing questions, run the **Record voice** workflow in the Actions tab. It saves the clips to
branches named `voice-part-0` to `voice-part-15`. To record only new questions, give it the id of the first one. Put the
files from all of them in one folder, along with any clips you already had, then:

```
python voice/pack.py CLIPS_FOLDER src/voice/michael
```

To fix just a few lines, run `record.py` on your own computer instead. Its first lines say what it needs.
