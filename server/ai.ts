import Anthropic from '@anthropic-ai/sdk';
import { randomUUID } from 'node:crypto';
import { HttpError } from './db.ts';
import type { Difficulty, Question } from '../shared/types.ts';

/** On when ANTHROPIC_API_KEY is set, or when QUIZVERSE_AI=1 says to use an `ant auth login` sign-in. */
export const aiConfigured = () => !!process.env.ANTHROPIC_API_KEY || process.env.QUIZVERSE_AI === '1';
let client: Anthropic | undefined;

const schema = {
  type: 'object', additionalProperties: false, required: ['questions'],
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false, required: ['text', 'correct', 'wrong'],
        properties: { text: { type: 'string' }, correct: { type: 'string' }, wrong: { type: 'array', items: { type: 'string' }, description: 'Exactly three wrong answers' } },
      },
    },
  },
};

export async function generateQuestions(topic: string, count: number, difficulty: Difficulty): Promise<Question[]> {
  client ??= new Anthropic();
  try {
    const r = await client.beta.messages.create({
      model: 'claude-opus-5-5', max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema } },
      system: 'You write multiple-choice quiz questions for a family-friendly game played by all ages. Each question has one clearly correct answer and three plausible wrong ones. Keep questions under 140 characters and answers under 50. Only use facts you are sure of.',
      messages: [{ role: 'user', content: `Write ${count} ${difficulty} questions. Topic: ${topic}` }],
    });
    if (r.stop_reason === 'refusal') throw new HttpError(422, 'The AI could not write questions on that topic. Try another one.');
    if (r.stop_reason === 'max_tokens') throw new HttpError(502, 'The AI ran out of room. Ask for fewer questions.');
    const text = r.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
    const raw = (JSON.parse(text) as { questions: { text: string; correct: string; wrong: string[] }[] }).questions;
    return raw.filter((q) => q.wrong.length >= 3).slice(0, count).map((q) => {
      const options = q.wrong.slice(0, 3), correct = Math.floor(Math.random() * 4); options.splice(correct, 0, q.correct);
      return { id: randomUUID(), type: 'choice', text: q.text, options, correct, time: 20 };
    });
  } catch (e) {
    if (e instanceof HttpError) throw e;
    if (e instanceof Anthropic.AuthenticationError) throw new HttpError(502, 'The AI key on this server was rejected.');
    if (e instanceof Anthropic.RateLimitError) throw new HttpError(503, 'The AI is busy. Try again in a minute.');
    console.error('AI generator:', e); throw new HttpError(502, 'The AI did not answer. Try again.');
  }
}
