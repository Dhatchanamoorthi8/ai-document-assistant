import { Pinecone } from '@pinecone-database/pinecone';

export const pinecone = new Pinecone({
  apiKey: process.env.PINECONE_API_KEY!,
});

export const getIndex = async () => {
  const indexName = process.env.PINECONE_INDEX_NAME || 'ai-doc-assistant';
  
  try {
    const existingIndexes = await pinecone.listIndexes();
    const exists = existingIndexes.indexes?.some(idx => idx.name === indexName);
    
    if (!exists) {
      console.log(`Creating Pinecone index: ${indexName}...`);
      await pinecone.createIndex({
        name: indexName,
        dimension: 384, // The dimension for 'sentence-transformers/all-MiniLM-L6-v2'
        metric: 'cosine',
        spec: {
          serverless: {
            cloud: 'aws',
            region: 'us-east-1'
          }
        }
      });
      // Wait for the index to be ready
      await new Promise(resolve => setTimeout(resolve, 5000));
      console.log(`Index ${indexName} created successfully.`);
    }
  } catch (error) {
    console.error('Error checking/creating Pinecone index:', error);
  }
  
  return pinecone.index(indexName);
};
