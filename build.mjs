/* Copies src/ to public/, then adds the Supabase library, app icons and manifest. */
import { cpSync, rmSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import sharp from 'sharp';

/* Supabase's public "anon" key. It ships in the web page, so it is safe to publish: the database rules
   in supabase/migrations decide what it can do. Never put the service_role key in this repo. */
const ANON = process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlocGl6bGFpenlraGVjZ3JsZGV6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg0MTQ3NzQsImV4cCI6MjExMzk5MDc3NH0.DR-avoxBZqX39CUED-c5Z216I7Uej8a0AyvPXqacR_c';
const BLACK = '#131316', ICON_V = 2; // Raise ICON_V when the icon changes, so phones fetch the new one.

rmSync('public', { recursive: true, force: true });
cpSync('src', 'public', { recursive: true });
rmSync('public/icon.svg');

writeFileSync('public/account.js', readFileSync('src/account.js', 'utf8').replace('__PUBLIC_ANON_KEY__', ANON));
const questions = JSON.parse(readFileSync('src/questions.json', 'utf8'));
questions.forEach((q, i) => { if (q.id !== i) throw new Error(`Question ${i} has id ${q.id}. Ids must match their order.`); });
writeFileSync('public/questions.json', JSON.stringify(questions));
for (const f of ['ort.wasm.min.js', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) copyFileSync('node_modules/onnxruntime-web/dist/' + f, 'public/ear/' + f);
copyFileSync('node_modules/@supabase/supabase-js/dist/umd/supabase.js', 'public/supabase.js');

const svg = readFileSync('src/icon.svg');
writeFileSync('public/buzzer.svg', svg);
for (const n of [180, 192, 512]) for (const name of ['buzzer', 'icon']) await sharp(svg).resize(n, n).flatten({ background: BLACK }).png().toFile(`public/${name}-${n}.png`);
const manifest = JSON.stringify({ name: 'Tossup trivia', short_name: 'Tossup', start_url: '/', display: 'browser', background_color: BLACK, theme_color: BLACK, icons: [192, 512].map(n => ({ src: `/buzzer-${n}.png?v=${ICON_V}`, sizes: `${n}x${n}`, type: 'image/png', purpose: 'any maskable' })) });
for (const f of ['app.webmanifest', 'manifest.webmanifest']) writeFileSync('public/' + f, manifest);
console.log('Built', questions.length, 'questions');
