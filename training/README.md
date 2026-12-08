# Dr.Screenplay Custom Cinema LLM (LoRA Fine-Tuning Kit)

Train your own cinema-specialized LLM (`dr-screenplay:latest`) on **Fountain screenplay formatting, scene turns, subtext dialogue, and English/Tamil/Tanglish scripts**, then host it privately via **Ollama** or **vLLM**.

## 1. Prepare Training Dataset
Place `.fountain` or `.txt` screenplays in `training/raw_scripts/`, then run:
```bash
python training/prepare_dataset.py --input training/raw_scripts --output training/dataset.jsonl
```

## 2. Fine-Tune with QLoRA (Qwen 2.5 7B / Llama 3.1 8B)
```bash
pip install transformers datasets peft trl accelerate bitsandbytes
python training/train_lora.py --dataset training/dataset.jsonl --base-model Qwen/Qwen2.5-7B-Instruct --output-dir training/dr-screenplay-lora
```

## 3. Serve Locally or in Cloud with Ollama
```bash
ollama create dr-screenplay:latest -f training/Modelfile
ollama run dr-screenplay:latest
```
In **Dr.Screenplay** web app, open **AI Engine** -> select **Self-Hosted Ollama LLM** -> set model to `dr-screenplay:latest`.
