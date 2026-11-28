/**
 * High-level architecture diagrams for each project, drawn only from what the
 * project description states. Rendered by components/Diagram.astro as themed SVG.
 * Coordinates are grid cells (x = column, y = row; fractions allowed).
 */
export type Tone = 'accent' | 'blue' | 'green' | 'purple' | 'yellow' | 'aqua' | 'orange';
export interface DNode {
  id: string;
  x: number;
  y: number;
  label: string;
  sub?: string;
  tone?: Tone;
}
export interface DEdge {
  from: string;
  to: string;
  label?: string;
  dashed?: boolean;
}
export interface DiagramDef {
  title: string;
  cols: number;
  rows: number;
  nodes: DNode[];
  edges: DEdge[];
}

export const DIAGRAMS: Record<string, DiagramDef> = {
  'personal-assistant': {
    title: 'Multi-agent assistant',
    cols: 4,
    rows: 3,
    nodes: [
      { id: 'user', x: 0, y: 1, label: 'User', sub: 'natural-language chat', tone: 'yellow' },
      { id: 'chat', x: 1, y: 1, label: 'Chatbot', sub: 'conversation layer', tone: 'blue' },
      { id: 'orch', x: 2, y: 1, label: 'LangGraph', sub: 'agent orchestration', tone: 'accent' },
      { id: 'rag', x: 2, y: 2, label: 'Multi-agent RAG', sub: 'retrieved context', tone: 'aqua' },
      { id: 'llm', x: 2, y: 0, label: 'LLM agents', sub: 'prompt-engineered', tone: 'purple' },
      { id: 'sched', x: 3, y: 0.5, label: 'Schedule meetings', sub: 'tool invocation', tone: 'green' },
      { id: 'mail', x: 3, y: 1.5, label: 'Summarize emails', sub: 'tool invocation', tone: 'green' },
    ],
    edges: [
      { from: 'user', to: 'chat' },
      { from: 'chat', to: 'orch' },
      { from: 'orch', to: 'llm' },
      { from: 'orch', to: 'rag' },
      { from: 'orch', to: 'sched' },
      { from: 'orch', to: 'mail' },
    ],
  },
  'meal-planning-assistant': {
    title: 'Constraint-aware planning with RAG',
    cols: 4,
    rows: 2,
    nodes: [
      { id: 'user', x: 0, y: 0, label: 'User constraints', sub: 'diet · budget', tone: 'yellow' },
      { id: 'agent', x: 1, y: 0, label: 'Planning agent', sub: 'agentic AI', tone: 'accent' },
      { id: 'retr', x: 2, y: 0, label: 'Retriever', sub: 'RAG', tone: 'aqua' },
      { id: 'corpus', x: 2, y: 1, label: 'Nutrition corpora', sub: 'recipes', tone: 'blue' },
      { id: 'llm', x: 3, y: 0, label: 'LLM', sub: 'plan generation', tone: 'purple' },
      { id: 'plan', x: 3, y: 1, label: 'Meal plan', sub: 'personalized', tone: 'green' },
    ],
    edges: [
      { from: 'user', to: 'agent' },
      { from: 'agent', to: 'retr', label: 'query' },
      { from: 'corpus', to: 'retr', dashed: true },
      { from: 'retr', to: 'llm', label: 'recipes' },
      { from: 'llm', to: 'plan', label: 'respects constraints' },
    ],
  },
  'gemma-text-to-sql': {
    title: 'Instruction-tuning for schema-aware SQL',
    cols: 4,
    rows: 2,
    nodes: [
      { id: 'data', x: 0, y: 0, label: 'Text-to-SQL data', sub: '100,000+ examples', tone: 'yellow' },
      { id: 'fmt', x: 1, y: 0, label: 'Instruction format', sub: 'question + schema', tone: 'blue' },
      { id: 'ft', x: 2, y: 0, label: 'Fine-tune', sub: 'Gemma-3B · Unsloth', tone: 'accent' },
      { id: 'model', x: 3, y: 0, label: 'Tuned model', sub: 'instruction-tuned', tone: 'purple' },
      { id: 'q', x: 2, y: 1, label: 'Question + schema', sub: 'at inference', tone: 'aqua' },
      { id: 'sql', x: 3, y: 1, label: 'SQL query', sub: 'schema-aware', tone: 'green' },
    ],
    edges: [
      { from: 'data', to: 'fmt' },
      { from: 'fmt', to: 'ft' },
      { from: 'ft', to: 'model' },
      { from: 'q', to: 'sql', dashed: true },
      { from: 'model', to: 'sql' },
    ],
  },
  'outfit-recommender': {
    title: 'Visual-semantic embeddings',
    cols: 4,
    rows: 2,
    nodes: [
      { id: 'img', x: 0, y: 0, label: 'Outfit images', tone: 'yellow' },
      { id: 'txt', x: 0, y: 1, label: 'Text', sub: 'descriptions', tone: 'yellow' },
      { id: 'resnet', x: 1, y: 0, label: 'ResNet-50', sub: 'feature extraction', tone: 'blue' },
      { id: 'bert', x: 1, y: 1, label: 'BERT', sub: 'semantic embeddings', tone: 'purple' },
      { id: 'tf', x: 2, y: 0.5, label: 'Transformers', sub: '+23% accuracy', tone: 'accent' },
      { id: 'rec', x: 3, y: 0.5, label: 'Recommendations', sub: 'outfits', tone: 'green' },
    ],
    edges: [
      { from: 'img', to: 'resnet' },
      { from: 'txt', to: 'bert' },
      { from: 'resnet', to: 'tf' },
      { from: 'bert', to: 'tf' },
      { from: 'tf', to: 'rec' },
    ],
  },
  'rl-car-simulation': {
    title: 'PPO training loop',
    cols: 3,
    rows: 2,
    nodes: [
      { id: 'agent', x: 0, y: 0, label: 'PPO agent', sub: 'PyTorch policy', tone: 'accent' },
      { id: 'env', x: 2, y: 0, label: 'Rocket League sim', sub: 'environment', tone: 'blue' },
      { id: 'reward', x: 2, y: 1, label: 'Custom rewards', sub: 'engineered', tone: 'yellow' },
      { id: 'train', x: 0, y: 1, label: 'Training pipeline', sub: 'policy update', tone: 'purple' },
      { id: 'res', x: 1, y: 0.5, label: '2× vs A2C', sub: 'goal efficiency', tone: 'green' },
    ],
    edges: [
      { from: 'agent', to: 'env', label: 'action' },
      { from: 'env', to: 'reward', label: 'state' },
      { from: 'reward', to: 'train', label: 'reward' },
      { from: 'train', to: 'agent', label: 'update' },
    ],
  },
  'medium-auto-tagger': {
    title: 'Extension + NLP backend',
    cols: 4,
    rows: 1,
    nodes: [
      { id: 'post', x: 0, y: 0, label: 'Medium post', tone: 'yellow' },
      { id: 'ext', x: 1, y: 0, label: 'Browser extension', sub: 'JavaScript', tone: 'blue' },
      { id: 'nlp', x: 2, y: 0, label: 'NLP backend', sub: 'Python', tone: 'accent' },
      { id: 'tags', x: 3, y: 0, label: 'Tags', sub: 'real-time', tone: 'green' },
    ],
    edges: [
      { from: 'post', to: 'ext' },
      { from: 'ext', to: 'nlp', label: 'text' },
      { from: 'nlp', to: 'tags' },
    ],
  },
  'healthcare-scheduling': {
    title: 'Genetic algorithm loop',
    cols: 3,
    rows: 2,
    nodes: [
      { id: 'pop', x: 0, y: 0, label: 'Population', sub: 'candidate schedules', tone: 'blue' },
      { id: 'fit', x: 1, y: 0, label: 'Fitness', sub: 'fixed-time treatments', tone: 'accent' },
      { id: 'sel', x: 2, y: 0, label: 'Selection', tone: 'purple' },
      { id: 'cross', x: 2, y: 1, label: 'Crossover', tone: 'purple' },
      { id: 'mut', x: 1, y: 1, label: 'Mutation', tone: 'purple' },
      { id: 'best', x: 0, y: 1, label: 'Best schedule', sub: '+15% vs Firefly', tone: 'green' },
    ],
    edges: [
      { from: 'pop', to: 'fit' },
      { from: 'fit', to: 'sel' },
      { from: 'sel', to: 'cross' },
      { from: 'cross', to: 'mut' },
      { from: 'mut', to: 'pop', label: 'next gen' },
      { from: 'mut', to: 'best', dashed: true },
    ],
  },
  'aggieland-art-trail': {
    title: 'Web app for an interactive art trail',
    cols: 4,
    rows: 2,
    nodes: [
      { id: 'visitor', x: 0, y: 0, label: 'Visitor', sub: 'on the trail', tone: 'yellow' },
      { id: 'web', x: 1, y: 0, label: 'React frontend', sub: 'JavaScript', tone: 'blue' },
      { id: 'fb', x: 2, y: 0, label: 'Firebase', sub: 'backend', tone: 'accent' },
      { id: 'py', x: 2, y: 1, label: 'Python', sub: 'backend', tone: 'purple' },
      { id: 'ach', x: 3, y: 0, label: 'Stamps', sub: '& achievements', tone: 'green' },
    ],
    edges: [
      { from: 'visitor', to: 'web' },
      { from: 'web', to: 'fb' },
      { from: 'py', to: 'fb', dashed: true },
      { from: 'fb', to: 'ach' },
    ],
  },
};
