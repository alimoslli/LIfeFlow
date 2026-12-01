#!/bin/sh
# The open models we can build the skyling on, in one place (owner, 2026-12-01: "the way we are training ... should and
# could be attached to any new open source model that comes out"). Every script that downloads, trains or serves the base
# model reads it from here:   . scripts/gpu/own-model/base-models.sh; base_model "${BASE_MODEL:-qwen38-27b}"
#
# What carries over to a new model, untouched: the made-up examples, the owner's grades and exam, the rules, the checks,
# the scoring plans. What does not: the trained add-on (a LoRA fits one model only), so each new base is trained again.
#
# Sets: HF_ID (where to download it), SHORT (its folder name), SKYLING (the trained model's served name), VLLM_FLAGS (how
# to serve it), GPUS (how many GPUs it needs: our scripts run on one box with one GPU), LAYOUT (which loader the trainer
# uses: only "qwen-vl" exists so far), and FITS (yes, or why not).
base_model() {
  case "$1" in
    qwen38-27b)
      # Qwen3.8-27B, Apache 2.0, Aug 2026. What every score so far is on.
      HF_ID=Qwen/Qwen3.8-27B; SHORT=qwen38-27b; SKYLING=skyling-27b; GPUS=1; LAYOUT=qwen-vl
      VLLM_FLAGS="--max-model-len 65536 --reasoning-parser qwen3 --tool-call-parser qwen3_coder"
      FITS=yes ;;
    ergo)
      # Amazon Ergo, open weights, released 2026-12-01: 1.1 trillion parameters, about 55 billion used per word, built
      # for coding agents. Its download name, license terms and serving flags are not checked yet (HF_ID is empty on
      # purpose). It needs about 8 large GPUs just to serve, so it cannot run on our one-GPU box.
      HF_ID=; SHORT=ergo; SKYLING=skyling-ergo; GPUS=8; LAYOUT=unknown
      VLLM_FLAGS=
      FITS="needs about 8 large GPUs (about 1,100 to 1,600 credits an hour) and a multi-GPU trainer we do not have yet" ;;
    *)
      echo "unknown base model '$1' (known: qwen38-27b, ergo)" >&2; return 1 ;;
  esac
  return 0
}

# Stops a run before any credits are spent on a model our scripts cannot handle.
base_model_ready() {
  [ "$FITS" = yes ] && [ -n "$HF_ID" ] && [ "$GPUS" = 1 ] && [ "$LAYOUT" = qwen-vl ] && return 0
  echo "base model '$SHORT' is not ready for our one-GPU scripts: ${FITS}" >&2
  return 1
}
