// Draws the contribution calendar as a small 3D scene in maroon and ivory.
// node contributions.mjs <login> <output.svg>, with GITHUB_TOKEN set. The numbers come from GitHub, nothing is made up.
import {mkdirSync, writeFileSync} from 'node:fs';
import {dirname} from 'node:path';

const [login, out] = process.argv.slice(2);
const query = `query($login: String!) { user(login: $login) { contributionsCollection { contributionCalendar { totalContributions weeks { contributionDays { contributionCount date weekday } } } } } }`;
const reply = await fetch('https://api.github.com/graphql', {method: 'POST', headers: {Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, 'Content-Type': 'application/json'}, body: JSON.stringify({query, variables: {login}})}).then(r => r.json());
const calendar = reply.data?.user?.contributionsCollection.contributionCalendar;
if (!calendar) throw new Error('GitHub sent no calendar: ' + JSON.stringify(reply.errors ?? reply));

const {weeks, totalContributions: total} = calendar;
const days = weeks.flatMap((w, i) => w.contributionDays.map(d => ({week: i, day: d.weekday, n: d.contributionCount, date: d.date})));
const best = days.reduce((a, b) => (b.n > a.n ? b : a));

const W = 880, H = 372, week = [14.2, 3], day = [-7.2, 6.2], x0 = 72, y0 = 128, tall = 62;
const tones = [['#e9dec9', '#d9ccb3', '#cdbfa4'], ['#dfa9a8', '#c98a8b', '#b87678'], ['#bb5a67', '#9f4351', '#8b3643'], ['#8e2137', '#74162a', '#611021'], ['#5f0c1f', '#490615', '#38030f']];
const level = n => (n ? Math.max(1, Math.ceil(4 * (n / best.n) ** 0.7)) : 0);
const height = n => (n ? 6 + (tall - 6) * (n / best.n) ** 0.7 : 0);
const at = (w, d) => [x0 + w * week[0] + d * day[0], y0 + w * week[1] + d * day[1]];
const points = list => list.map(p => p.map(v => +v.toFixed(1)).join()).join(' ');

function tile({week: w, day: d, n}) {
  const s = 0.86, a = at(w, d), b = at(w + s, d), c = at(w + s, d + s), e = at(w, d + s), h = height(n), up = ([x, y]) => [x, y - h], [top, left, right] = tones[level(n)];
  const sides = h ? `<path fill="${left}" d="M${points([e, c, up(c), up(e)]).replaceAll(' ', 'L')}z"/><path fill="${right}" d="M${points([c, b, up(b), up(c)]).replaceAll(' ', 'L')}z"/>` : '';
  return `${sides}<path fill="${top}" d="M${points([up(a), up(b), up(c), up(e)]).replaceAll(' ', 'L')}z"/>`;
}

// weeks further back are drawn first; inside a week the far side comes first
const scene = weeks.map((_, i) => `<g class="w" style="--i:${i}">${days.filter(d => d.week === i).sort((a, b) => a.day - b.day).map(tile).join('')}</g>`).join('\n');

let frame = '';
if (best.n) {
  const s = 0.86, a = at(best.week, best.day), b = at(best.week + s, best.day), e = at(best.week, best.day + s), c = at(best.week + s, best.day + s), pad = 7;
  const l = e[0] - pad, r = b[0] + pad, t = a[1] - height(best.n) - pad, u = c[1] + pad, k = 8;
  const when = new Date(best.date + 'T00:00:00Z').toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'});
  const text = `busiest day: ${best.n} on ${when}`, w = text.length * 7.4 + 18, x = Math.min(l, W - 28 - w);
  frame = `<g class="find" style="--i:${best.week}">${["#fffdf8:5", "#d0233f:2.5"].map(v => v.split(":")).map(([ink, wide]) => `<path fill="none" stroke="${ink}" stroke-width="${wide}" d="M${l} ${t + k}V${t}H${l + k}M${r - k} ${t}H${r}V${t + k}M${r} ${u - k}V${u}H${r - k}M${l + k} ${u}H${l}V${u - k}"/>`).join("")}<rect x="${x}" y="${t - 27}" width="${w}" height="21" rx="4" fill="#5f0c1f"/><text x="${x + 9}" y="${t - 12}" class="tag">${text}</text></g>`;
}

const month = new Intl.DateTimeFormat('en', {month: 'short', timeZone: 'UTC'});
let last = '';
const months = weeks.map((w, i) => {
  const m = month.format(new Date(w.contributionDays[0].date + 'T00:00:00Z')), fresh = m !== last; last = m;
  if (!fresh || i > weeks.length - 3 || (i === 0 && month.format(new Date(weeks[2].contributionDays[0].date + 'T00:00:00Z')) !== m)) return '';
  const [x, y] = at(i, 7.4); return `<text class="m" x="${x.toFixed(1)}" y="${(y + 12).toFixed(1)}">${m}</text>`;
}).join('');

mkdirSync(dirname(out), {recursive: true});
writeFileSync(out, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${total} contributions in the last year">
<style>
text{font-family:Georgia,"Times New Roman",serif;fill:#231a1c}
.m{font-size:12px;fill:#6d5a52}.tag{font:600 12px ui-monospace,Menlo,Consolas,monospace;fill:#f7ead9}
.w{animation:wave 5s ease-in-out calc(var(--i)*70ms) infinite}
.find{animation:wave 5s ease-in-out calc(var(--i)*70ms) infinite}
@keyframes wave{0%,40%,100%{transform:none}20%{transform:translateY(-7px)}}
@media (prefers-reduced-motion:reduce){.w,.find{animation:none}}
</style>
<rect width="${W}" height="${H}" rx="16" fill="#f4ecdd"/>
<text x="32" y="52" font-size="28">${total} contribution${total === 1 ? '' : 's'}</text>
<text x="32" y="75" font-size="15" font-style="italic" fill="#6d5a52">in the last year</text>
${scene}
${months}
${frame}
</svg>
`);
console.log(`${total} contributions, busiest day ${best.date} with ${best.n}`);
