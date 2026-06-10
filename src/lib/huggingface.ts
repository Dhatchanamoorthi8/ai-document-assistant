import { HfInference } from '@huggingface/inference';

// Initialize the Hugging Face Inference client
export const hf = new HfInference(process.env.HUGGINGFACE_API_KEY!);

// The model we'll use for generating embeddings (converting text to vector numbers)
export const EMBEDDING_MODEL = 'sentence-transformers/all-MiniLM-L6-v2';

// The model we'll use for the actual Chat/Question Answering
// Note: zephyr-7b-beta was retired from HF Inference API providers
export const CHAT_MODEL = 'Qwen/Qwen2.5-7B-Instruct';
