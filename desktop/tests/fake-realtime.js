/**
 * A scripted stand-in for the browser's WebRTC peer connection, for LifeFlow for Mac's tests only (never shipped, never a model).
 * It is injected into the skyling's window before the page runs. Everything else is real: the page's own live voice code, the
 * session route with its AI gate, hold and limits, the tool relay (/api/jarvis/voice/tool) and the records it saves. What the
 * stub does is what a realtime call would do on the wire:
 *   you speak (speech_started, transcript) -> the model asks for a tool -> the page runs it on the server and sends the result
 *   -> the model answers aloud: a noise voice whose loudness rises and falls, with its words arriving as they are "spoken".
 * window.__fakeVoice = { said: string[], toolArgs: object } is read by the tests.
 */
(() => {
  const cfg = () => window.__fakeVoiceScript ?? {};
  window.__fakeVoice = { said: [], sent: [], started: 0, updates: [], bytes: 0, images: [] };

  class FakeChannel {
    readyState = "connecting";
    onopen = null;
    onmessage = null;
    close() {
      this.readyState = "closed";
    }
    emit(ev) {
      this.onmessage?.({ data: JSON.stringify(ev) });
    }
    send(raw) {
      // a real data channel refuses one message over 256 KiB (Chromium's limit); so does this one
      if (String(raw).length > 262144) throw new TypeError("RTCDataChannel send: message too large");
      const msg = JSON.parse(raw);
      window.__fakeVoice.sent.push(msg.type);
      // a look at the screen goes into the call as one input image (sizes only are kept here, never the picture)
      const pic = msg.type === "conversation.item.create" ? msg.item?.content?.find((c) => c.type === "input_image") : null;
      if (pic) {
        // sizes and words only, never the picture: its pixel size is read from the PNG or JPEG header
        const bin = atob(String(pic.image_url).split(",")[1].slice(0, 100000));
        const at = (i) => bin.charCodeAt(i);
        let dims = null;
        if (at(0) === 0x89)
          dims = {
            width: ((at(16) << 24) | (at(17) << 16) | (at(18) << 8) | at(19)) >>> 0,
            height: ((at(20) << 24) | (at(21) << 16) | (at(22) << 8) | at(23)) >>> 0,
          };
        else {
          for (let i = 2; i < bin.length - 9;) {
            if (at(i) !== 0xff) break;
            const m = at(i + 1);
            if (m >= 0xc0 && m <= 0xc3) {
              dims = { height: (at(i + 5) << 8) | at(i + 6), width: (at(i + 7) << 8) | at(i + 8) };
              break;
            }
            i += 2 + ((at(i + 2) << 8) | at(i + 3));
          }
        }
        const text = msg.item.content.find((c) => c.type === "input_text")?.text ?? "";
        window.__fakeVoice.images.push({ chars: String(pic.image_url).length, head: String(pic.image_url).slice(0, 23), detail: pic.detail, text, ...dims });
      }
      if (msg.type === "session.update") {
        // what the real service does with the call's own settings: it keeps them (and says what it runs with), or refuses them with an error about this message
        window.__fakeVoice.updates.push(msg);
        if (cfg().refuseSettings)
          setTimeout(
            () =>
              this.emit({ type: "error", error: { type: "invalid_request_error", code: "unknown_parameter", param: "session.tools", event_id: msg.event_id } }),
            50,
          );
        else setTimeout(() => this.emit({ type: "session.updated", session: msg.session }), 50);
      }
      if (msg.type === "response.create") this.answer();
    }
    answer() {
      const words = (cfg().answer ?? "Done. I added it to your list.").split(" ");
      const gain = window.__fakeVoice.gain;
      let i = 0;
      let said = "";
      const levels = [0.9, 0.12, 0.5, 0.0, 0.9, 0.25];
      const timer = setInterval(() => {
        if (gain) gain.gain.value = levels[i % levels.length];
        if (i < words.length) {
          said += (i ? " " : "") + words[i];
          this.emit({ type: "response.output_audio_transcript.delta", delta: (i ? " " : "") + words[i] });
        }
        i++;
        if (i > words.length + 2) {
          clearInterval(timer);
          if (gain) gain.gain.value = 0;
          this.emit({ type: "response.output_audio_transcript.done", transcript: said });
          window.__fakeVoice.said.push(said);
          this.emit({ type: "response.done", response: { usage: { input_tokens: 10, output_tokens: 10 } } });
        }
      }, 280);
    }
    script() {
      const c = cfg();
      const at = (ms, fn) => setTimeout(fn, ms);
      at(400, () => this.emit({ type: "input_audio_buffer.speech_started" }));
      at(1500, () => this.emit({ type: "input_audio_buffer.speech_stopped" }));
      at(1600, () =>
        this.emit({ type: "conversation.item.input_audio_transcription.completed", transcript: c.heard ?? "Add a to-do called Call the dentist." }),
      );
      if (c.refuseSettings) return;
      if (c.silent) return;
      at(1800, () => {
        this.emit({
          type: "response.function_call_arguments.done",
          call_id: c.callId ?? `call_fake_${Date.now()}`,
          name: c.tool ?? "create_tasks",
          arguments: JSON.stringify(c.args ?? { tasks: [{ title: "Call the dentist" }] }),
        });
        this.emit({ type: "response.done", response: { usage: { input_tokens: 10, output_tokens: 10 } } });
      });
    }
  }

  class FakePeer {
    connectionState = "new";
    onconnectionstatechange = null;
    ontrack = null;
    createDataChannel() {
      this.channel = new FakeChannel();
      return this.channel;
    }
    addTrack() {}
    async createOffer() {
      return { type: "offer", sdp: "v=0\r\n" };
    }
    async setLocalDescription() {}
    async setRemoteDescription() {
      const ctx = new AudioContext();
      const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const dest = ctx.createMediaStreamDestination();
      src.connect(gain).connect(dest);
      src.start();
      window.__fakeVoice.gain = gain;
      window.__fakeVoice.started++;
      this.connectionState = "connected";
      // the sound bytes the call has received: none when the script says the track carries nothing
      this.getStatsBytes = () => (cfg().noSound ? 0 : (window.__fakeVoice.bytes += 1200));
      setTimeout(() => {
        this.ontrack?.({ streams: [dest.stream], track: { muted: false } });
        this.channel.readyState = "open";
        this.channel.onopen?.();
        this.channel.script();
      }, 50);
    }
    async getStats() {
      const rows = [{ type: "inbound-rtp", kind: "audio", bytesReceived: this.getStatsBytes?.() ?? 0 }];
      return { forEach: (fn) => rows.forEach(fn) };
    }
    close() {
      this.connectionState = "closed";
    }
  }
  window.RTCPeerConnection = FakePeer;
})();
