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
  window.__fakeVoice = {
    said: [],
    sent: [],
    started: 0,
    updates: [],
    bytes: 0,
    images: [],
    items: [],
    outputs: [],
    responses: 0,
    cancelled: 0,
    active: 0,
    overlap: 0,
    log: [],
  };

  class FakeChannel {
    readyState = "connecting";
    onopen = null;
    onmessage = null;
    close() {
      this.readyState = "closed";
      // a hung-up call says nothing more: its running answer stops and takes its count with it
      if (this.timer) {
        clearInterval(this.timer);
        this.timer = null;
        window.__fakeVoice.active--;
        if (window.__fakeVoice.gain) window.__fakeVoice.gain.gain.value = 0;
        window.__fakeVoice.said.push(this.saidSoFar ?? "");
      }
    }
    emit(ev) {
      if (this.readyState === "closed") return;
      window.__fakeVoice.log.push(`<${ev.type.split(".").pop()}`);
      this.onmessage?.({ data: JSON.stringify(ev) });
    }
    send(raw) {
      // a real data channel refuses one message over 256 KiB (Chromium's limit); so does this one
      if (String(raw).length > 262144) throw new TypeError("RTCDataChannel send: message too large");
      const msg = JSON.parse(raw);
      window.__fakeVoice.sent.push(msg.type);
      // a look at the screen goes into the call as one input image (sizes only are kept here, never the picture)
      const pic = msg.type === "conversation.item.create" ? msg.item?.content?.find((c) => c.type === "input_image") : null;
      // what went into the conversation, in order (kinds only, never words or pictures), and what the tools answered
      if (msg.type === "conversation.item.create") {
        const it = msg.item ?? {};
        window.__fakeVoice.items.push(pic ? "image" : it.type === "function_call_output" ? "output" : String(it.type));
        if (it.type === "function_call_output") window.__fakeVoice.outputs.push(String(it.output));
      }
      if (pic && window.__fakeVoice.active > 0) window.__fakeVoice.imageDuringAnswer = (window.__fakeVoice.imageDuringAnswer ?? 0) + 1;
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
      if (msg.type === "input_audio_buffer.commit" && cfg().noStop)
        setTimeout(
          () => this.emit({ type: "conversation.item.input_audio_transcription.completed", transcript: cfg().heard ?? "Add a to-do called Call the dentist." }),
          150,
        );
      if (msg.type === "response.create") this.respond();
      if (msg.type === "output_audio_buffer.clear" && this.tail) {
        // what is still coming out of the speakers (the tail of an answer made faster than it is spoken) stops at once
        clearTimeout(this.tail);
        this.tail = null;
        if (window.__fakeVoice.gain) window.__fakeVoice.gain.gain.value = 0;
      }
      if (msg.type === "response.cancel" || msg.type === "output_audio_buffer.clear") this.cancel();
      window.__fakeVoice.log.push(msg.type);
    }
    // What the model does with a response request: the first one of a turn asks for the scripted tool, every later one answers aloud.
    // A request while one is running is what the real service refuses; it is counted here so the tests can say it never happened.
    respond() {
      const c = cfg();
      const v = window.__fakeVoice;
      if (v.active) v.overlap++;
      if (c.silent || c.refuseSettings) return;
      v.responses++;
      // the service says a response has begun (the page's own bookkeeping starts from it)
      setTimeout(() => this.emit({ type: "response.created", response: {} }), 10);
      // script.toolSeq: [{ tool, args }, ...]: each turn's first response asks for the next tool, and the response after its result answers aloud
      if (c.toolSeq && !this.afterTool && (this.seqAt ?? 0) < c.toolSeq.length) {
        const t = c.toolSeq[(this.seqAt = (this.seqAt ?? 0) + 1) - 1];
        this.afterTool = true;
        v.active++;
        setTimeout(() => {
          this.emit({
            type: "response.function_call_arguments.done",
            call_id: `call_seq_${Date.now()}_${this.seqAt}`,
            name: t.tool,
            arguments: JSON.stringify(t.args ?? {}),
          });
          v.active--;
          this.emit({ type: "response.done", response: { usage: { input_tokens: 10, output_tokens: 10 } } });
        }, 100);
        return;
      }
      if (c.toolSeq) {
        this.afterTool = false;
        return this.answer();
      }
      if (!this.toolDone && !c.noTool) {
        this.toolDone = true;
        v.active++;
        setTimeout(() => {
          this.emit({
            type: "response.function_call_arguments.done",
            call_id: c.callId ?? `call_fake_${Date.now()}`,
            name: c.tool ?? "create_tasks",
            arguments: JSON.stringify(c.args ?? { tasks: [{ title: "Call the dentist" }] }),
          });
          v.active--;
          this.emit({ type: "response.done", response: { usage: { input_tokens: 10, output_tokens: 10 } } });
        }, 100);
        return;
      }
      this.answer();
    }
    cancel() {
      const v = window.__fakeVoice;
      if (!this.timer) return;
      clearInterval(this.timer);
      this.timer = null;
      v.cancelled++;
      v.active--;
      if (v.gain) v.gain.gain.value = 0;
      this.emit({ type: "response.done", response: { status: "cancelled", usage: { input_tokens: 10, output_tokens: 10 } } });
    }
    answer() {
      const words = (cfg().answer ?? "Done. I added it to your list.").split(" ");
      const gain = window.__fakeVoice.gain;
      let i = 0;
      let said = "";
      window.__fakeVoice.active++;
      // things that happen on the wire while the first spoken answer plays (an echo of her own voice, a noise burst, a person talking over her)
      if (!this.answered) {
        this.answered = true;
        for (const e of cfg().duringAnswer ?? []) setTimeout(() => this.emit(e.ev), e.after);
      }
      const levels = [0.9, 0.12, 0.5, 0.0, 0.9, 0.25];
      const begin = () => {
        const timer = (this.timer = setInterval(() => {
          if (gain) gain.gain.value = levels[i % levels.length];
          if (i < words.length) {
            said += (i ? " " : "") + words[i];
            this.saidSoFar = said;
            this.emit({ type: "response.output_audio_transcript.delta", delta: (i ? " " : "") + words[i] });
          }
          i++;
          if (i > words.length + 2) {
            clearInterval(timer);
            this.timer = null;
            window.__fakeVoice.active--;
            // script.audioTail: her voice is still coming out of the speakers this long after the service says the answer is done
            if (gain) gain.gain.value = cfg().audioTail ? 0.6 : 0;
            if (gain && cfg().audioTail)
              this.tail = setTimeout(() => {
                this.tail = null;
                gain.gain.value = 0;
              }, cfg().audioTail);
            this.emit({ type: "response.output_audio_transcript.done", transcript: said });
            window.__fakeVoice.said.push(said);
            this.emit({ type: "response.done", response: { usage: { input_tokens: 10, output_tokens: 10 } } });
          }
        }, 280));
      };
      // script.answerDelay: the service takes this long before the first word of an answer (so a person can speak again before any of it is heard)
      if (cfg().answerDelay) this.timer = setTimeout(begin, cfg().answerDelay);
      else begin();
    }
    script() {
      const c = cfg();
      const at = (ms, fn) => setTimeout(fn, ms);
      for (const m of c.micAt ?? []) at(m.after, () => window.__fakeVoice.micGain && (window.__fakeVoice.micGain.gain.value = m.gain));
      if (c.heard !== null) {
        at(400, () => this.emit({ type: "input_audio_buffer.speech_started" }));
        // noStop: the service's own detector never closes the turn (background sound); only a commit ends it, and the transcript follows that
        if (c.noStop) return void (c.refuseSettings || c.silent || (c.events ?? []).forEach((e) => at(e.after, () => this.emit(e.ev))));
        at(1500, () => this.emit({ type: "input_audio_buffer.speech_stopped" }));
        at(1600, () =>
          this.emit({ type: "conversation.item.input_audio_transcription.completed", transcript: c.heard ?? "Add a to-do called Call the dentist." }),
        );
      }
      if (c.refuseSettings) return;
      if (c.silent) return;
      // extra things that happen on the wire, at times after the call opens (a noise burst, an echo of her own voice, a person talking over her)
      for (const e of c.events ?? []) at(e.after, () => this.emit(e.ev));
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

  // A mic whose loudness the script sets (script.mic: true; script.micAt: [{ after, gain }]), so the page's own level reading sees speech and quiet.
  const realGetUserMedia = navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices);
  if (realGetUserMedia)
    navigator.mediaDevices.getUserMedia = (c) => {
      if (!cfg().mic || !c?.audio) return realGetUserMedia(c);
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
      window.__fakeVoice.micGain = gain;
      return Promise.resolve(dest.stream);
    };
})();
