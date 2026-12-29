// Пірат «Да, капитан!» 🫡: частини малюнка (для сценки captain.js) і маленький смайл — у чат, панель і реакції
import { h } from './ui.js';

export const AYE = '🫡';
const svg = (box, body, p) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" width="100%" height="100%">${p}${body}</svg>`;
// id градієнтів — із приставкою частини: на одній сторінці кілька svg
const skin = (p) => `<radialGradient id="${p}s" cx=".36" cy=".28" r=".85"><stop offset="0" stop-color="#FFF0A0"/><stop offset=".45" stop-color="#FFD24A"/><stop offset=".8" stop-color="#FDB32A"/><stop offset="1" stop-color="#E98A1C"/></radialGradient>`;
const gold = (p) => `<linearGradient id="${p}g" x2=".3" y2="1"><stop offset="0" stop-color="#FFF1B8"/><stop offset=".5" stop-color="#F0BC45"/><stop offset="1" stop-color="#B87A1E"/></linearGradient>`;
const line = (id, a, b, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
const defs = (...d) => `<defs>${d.join('')}</defs>`;

const SKULL = '<g transform="translate(0 -44)"><path d="M-11 7L11 -3M-11 -3L11 7" stroke="#FFF9EA" stroke-width="3.4" stroke-linecap="round"/><path d="M-8 -5.500a8 7.500 0 1 1 16 0q0 4 -3.500 5.500v3.500h-9v-3.500q-3.500 -1.500 -3.500 -5.500z" fill="#FFF9EA"/><circle cx="-3.200" cy="-5" r="2.100" fill="#2A2235"/><circle cx="3.200" cy="-5" r="2.100" fill="#2A2235"/><path d="M-1.500 1v2.500M1.500 1v2.500" stroke="#2A2235" stroke-width="1"/></g>';

// Обличчя: очі й рот — окремі групи з класами, сценка їх перемикає
const eye = (x) => `<ellipse cx="${x}" cy="-3" rx="7.500" ry="10" fill="#33202B"/><circle cx="${x + 2.6}" cy="-7.500" r="3.100" fill="#fff"/><circle cx="${x - 2.4}" cy="1.500" r="1.500" fill="#fff" opacity=".75"/>`;
const faceBody = (p) => `<circle r="50" fill="url(#${p}s)"/><ellipse cx="-19" cy="32" rx="22" ry="8" fill="#fff" opacity=".10"/>
<ellipse cx="-31" cy="14" rx="9.500" ry="6" fill="#FF7A5A" opacity=".5"/><ellipse cx="32" cy="14" rx="9.500" ry="6" fill="#FF7A5A" opacity=".5"/>
<path d="M-47.500 -15Q0 -34 47.500 -15Q43 -39 20 -47Q0 -52 -20 -47Q-43 -39 -47.500 -15Z" fill="url(#${p}r)"/><g fill="#fff" opacity=".85"><circle cx="-34" cy="-25" r="2.400"/><circle cx="-18" cy="-31" r="2.400"/><circle cx="18" cy="-31" r="2.400"/><circle cx="34" cy="-25" r="2.400"/></g>
<circle cx="-50" cy="13" r="5" fill="none" stroke="url(#${p}g)" stroke-width="3"/><g>${eye(-16)}</g>`;
const OPEN = eye(17);
const WINK = '<path d="M8 -1q9 -10 19 0" fill="none" stroke="#33202B" stroke-width="5" stroke-linecap="round"/>';
const SMALL = '<path d="M-11 21q12 8 25 0" fill="none" stroke="#7A2433" stroke-width="4.200" stroke-linecap="round"/>';
const LAUGH = '<path d="M-20 15q20 6 42 0q-1 25 -21 25q-20 0 -21 -25z" fill="#6B1B30"/><path d="M-11 34q11 -10 23 -1q-4 7 -11 7q-8 0 -12 -6z" fill="#FF7487"/><path d="M-19.500 16q20 6 41 0q0 4 -1.500 6.500q-19 4 -38 0q-1.500 -3 -1.500 -6.500z" fill="#fff"/>';
const faceDefs = (p) => defs(skin(p), gold(p), line(`${p}r`, '#EF5166', '#B3243F'));

const hat = (p) => `<path d="M34 -56q8 -34 42 -30q-2 27 -32 38z" fill="url(#${p}f)"/><path d="M38 -54q12 -22 33 -29M50 -67l3 -11M56 -71l12 1M45 -61l-1 -11M51 -62l13 -3" stroke="#FFD0D6" stroke-width="1.500" fill="none" stroke-linecap="round"/>
<path d="M-27 -36Q-27 -76 0 -76Q27 -76 27 -36Z" fill="url(#${p}h)"/><path d="M-17 -64q6 -8 15 -8" stroke="#8A7BA6" stroke-width="3" fill="none" stroke-linecap="round" opacity=".7"/>
<path d="M-68 -27Q-52 -68 0 -60Q52 -68 68 -27Q38 -45 0 -21Q-38 -45 -68 -27Z" fill="url(#${p}h)" stroke="url(#${p}g)" stroke-width="5" stroke-linejoin="round"/><path d="M-50 -46Q-32 -57 -12 -55" stroke="#8A7BA6" stroke-width="2.600" fill="none" stroke-linecap="round" opacity=".7"/>${SKULL}`;
const hatDefs = (p) => defs(gold(p), line(`${p}h`, '#51466A', '#201A2C'), line(`${p}f`, '#FF7D8C', '#C62A48', 0.2));

// Рука: рукав камзола з мереживом, долоня дощечкою. Обертання — навколо ліктя (0, 0)
const arm = (p) => `<path d="M-12 6L-9 -25H9L12 6Q0 12 -12 6Z" fill="url(#${p}c)"/><path d="M-12 -22h24v-9h-24z" fill="url(#${p}g)"/><circle cx="-5" cy="-26.500" r="1.600" fill="#8A5712"/><circle cx="5" cy="-26.500" r="1.600" fill="#8A5712"/>
<path d="M-11 -30q-2 -5 2 -6q2 -3 5 -1q4 -3 7 0q4 -2 6 1q4 2 2 6z" fill="#fff" stroke="#D9D3E6" stroke-width=".8"/>
<path d="M6 -44q9 -1 11 -9q1 -5 -3 -5q-3 0 -4 4l-5 3z" fill="url(#${p}s)" stroke="#C9761A" stroke-width="1.300"/>
<path d="M-9 -36q-2 -12 -1 -22q.5 -5 4 -5q1 -6 5 -6q4 0 4.500 5q4 0 4.500 5q.8 12 -2.500 23q-7 4 -14.500 0z" fill="url(#${p}s)" stroke="#C9761A" stroke-width="1.300"/><path d="M-5.500 -61l.8 13M-.2 -64l.2 15M4 -62l-.6 13" stroke="#C9761A" stroke-width="1.100" stroke-linecap="round" opacity=".75"/>`;
const armDefs = (p) => defs(skin(p), gold(p), line(`${p}c`, '#C23A55', '#7A1D38', 1, 0));

const CANNON_BARREL = `${defs(gold('b'), `<linearGradient id="bi" x2="0" y2="1"><stop offset="0" stop-color="#8E8AA3"/><stop offset=".25" stop-color="#5A5670"/><stop offset="1" stop-color="#1E1B2A"/></linearGradient>`)}
<circle cx="7" cy="20" r="5" fill="url(#bg)"/><path d="M10 8Q46 7 84 11V29Q46 33 10 32Q5 20 10 8Z" fill="url(#bi)"/><rect x="82" y="6" width="9" height="28" rx="3.500" fill="url(#bg)"/><rect x="20" y="6.500" width="6" height="27" rx="2.500" fill="url(#bg)"/><rect x="54" y="7.500" width="5" height="25" rx="2.500" fill="url(#bg)"/><path d="M28 12q24 -1 25 0M62 13h17" stroke="#C9C5DB" stroke-width="2" stroke-linecap="round" opacity=".6"/>`;
const WHEEL = `${defs(line('wv', '#C98A4E', '#7A4522'))}<circle cx="20" cy="20" r="16.500" fill="none" stroke="url(#wv)" stroke-width="5"/><circle cx="20" cy="20" r="19" fill="none" stroke="#4A3040" stroke-width="2"/><path d="M20 5v30M5 20h30M9.500 9.500l21 21M30.500 9.500l-21 21" stroke="#A9683A" stroke-width="3"/><circle cx="20" cy="20" r="5" fill="#E8B84A" stroke="#8A5712" stroke-width="1.200"/>`;
const TRAIL = `${defs(line('tw', '#C98A4E', '#6E3C1E'))}<path d="M2 33L30 6q8 -4 18 -2l12 5q5 3 2 8l-6 5q-12 -5 -22 1L12 38q-7 2 -10 -5z" fill="url(#tw)" stroke="#4A3040" stroke-width="1.600" stroke-linejoin="round"/><path d="M9 32L33 11" stroke="#E8B27A" stroke-width="2" stroke-linecap="round" opacity=".6"/>`;
const FLAG = `${defs('<linearGradient id="fl"><stop offset="0" stop-color="#4B4162"/><stop offset=".3" stop-color="#2A2338"/><stop offset=".6" stop-color="#443A5A"/><stop offset="1" stop-color="#211B2D"/></linearGradient>')}<path d="M64 4Q48 -3 33 4T2 4V42Q18 49 33 42T64 42Z" fill="url(#fl)" stroke="#6A5E86" stroke-width="1"/><g transform="translate(33 68) scale(1.05)">${SKULL}</g>`;
// Білий хвилястий папужка: дивиться ліворуч, на пірата; крило — окремим шаром
const PARROT = `${defs(line('pr', '#FFFFFF', '#D3E1F2', 0.4))}<path d="M29 38L35 58.500q3 1.500 5 -.5L38 34z" fill="#C3D5EC" stroke="#8497B4" stroke-width="1" stroke-linejoin="round"/><path d="M33.500 42l3.500 15" stroke="#5D6F8E" stroke-width="1.300" stroke-linecap="round"/><path d="M10 14.500Q10 3.500 21 3.500Q31 3.500 34 15Q40 26 37 36Q34 44 26 44Q16 43 13 33Q11 26 12 21Q10 18 10 14.500z" fill="url(#pr)" stroke="#8497B4" stroke-width="1"/><path d="M22 6q3 1 4 4M26 6q3 2 4 6M22.500 10.500q3 1 3.500 4.500M27.500 12.500q3 1.500 3.500 5M24 16q3 .5 4 3.500M30.500 17.500q2 1 3 3.500" fill="none" stroke="#4A5267" stroke-width="1.400" stroke-linecap="round"/><path d="M9.500 14.500Q5.500 18 9 23Q13 21 13.500 16z" fill="#F6C566" stroke="#B9842E" stroke-width=".8" stroke-linejoin="round"/><ellipse cx="11.300" cy="13.800" rx="2.600" ry="2.100" fill="#5B8FE0"/><ellipse cx="18.500" cy="20.500" rx="3.300" ry="2.200" fill="#8E8BEA"/><g fill="#33394A"><circle cx="14" cy="23.500" r="1.200"/><circle cx="17.500" cy="25" r="1.200"/><circle cx="21.300" cy="24.300" r="1.200"/></g><circle cx="17.500" cy="12" r="2.900" fill="#222"/><circle cx="16.600" cy="11" r="1" fill="#fff"/><path d="M24 43v4M29 43v4" stroke="#D98E8E" stroke-width="2.400" stroke-linecap="round"/>`;

export const ART = {
  face: svg('-56 -56 112 112', faceBody('a'), faceDefs('a')),
  // Око, рот і крило — окремими шарами: рух усередині svg перемальовував би всю картинку щокадру
  open: svg('-56 -56 112 112', OPEN, ''),
  wink: svg('-56 -56 112 112', WINK, ''),
  small: svg('-56 -56 112 112', SMALL, ''),
  laugh: svg('-56 -56 112 112', LAUGH, ''),
  hat: svg('-74 -92 152 78', hat('t'), hatDefs('t')),
  arm: svg('-20 -74 42 86', arm('m'), armDefs('m')),
  barrel: svg('0 0 94 40', CANNON_BARREL, ''),
  trail: svg('0 0 84 40', TRAIL, ''),
  wheel: svg('0 0 40 40', WHEEL, ''),
  flag: svg('0 -2 66 50', FLAG, ''),
  parrot: svg('4 0 44 60', PARROT, ''),
  wing: svg('4 0 44 60', '<path d="M25 22Q36 19 39 29Q41 37 40 46Q31 43 26 34Q22 27 25 22z" fill="url(#pw)" stroke="#8497B4" stroke-width="1" stroke-linejoin="round"/><path d="M27 26q3 2 6 -1M27 30q4 2 9 -2M29 34q4 1.500 9 -2M32 38q3 1 7 -2M35 41.500q2 .5 4.500 -1" fill="none" stroke="#4A5267" stroke-width="1.400" stroke-linecap="round"/>', defs(line('pw', '#FFFFFF', '#CBDAEE', 0.3))),
};

let icon = '';
// Картинкою, а не вкладеним svg: у чаті їх може бути багато
export function pirateFace() {
  icon ||= `data:image/svg+xml,${encodeURIComponent(svg('-84 -96 164 152', `${faceBody('i')}${OPEN}${LAUGH}${hat('i')}<g transform="translate(-63 22) rotate(27)">${arm('i')}</g>`, faceDefs('i') + hatDefs('i') + armDefs('i')))}`;
  return h('img', { class: 'cap-face', src: icon, alt: 'Да, капитан!', draggable: 'false' });
}
