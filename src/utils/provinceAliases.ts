import type { Province } from '../types/domain';
import { removeAccents } from './format';

interface AliasEntry {
  phrase: string;
  normalizedProvinceName: string;
  allowFuzzy: boolean;
}

interface TokenSpan {
  word: string;
  start: number;
  end: number;
}

interface MatchSpan {
  start: number;
  end: number;
  normalizedProvinceName: string;
  exact: boolean;
}

const FUZZY_STOPWORDS = new Set([
  'tao don',
  'muon tao',
  'khach nhan',
  'nhan hang',
  'giao hang',
  'gia hang',
  'hang hoa',
  'hang chuan',
  'chuan bi',
  'dien thoai',
  'so dien',
  'trung tam',
  'buu cuc',
  'dia chi',
  'tiet kiem',
  'hoa toc',
  'tien hang',
  'coc truoc',
  'thanh toan',
  'chuyen phat',
  'van chuyen',
  'thong tin',
]);

const ALIASES_BY_PROVINCE: Record<string, string[]> = {
  // Miền Bắc (25)
  'ha noi': [
    'ha noi', 'hn', 'cau giay', 'hoan kiem', 'long bien', 'ha dong', 'thanh xuan',
    'dong da', 'hoang mai', 'ba dinh', 'quan hai ba trung', 'nam tu liem',
    'bac tu liem', 'my dinh', 'tay ho', 'gia lam', 'dong anh', 'soc son',
  ],
  'hai phong': ['hai phong', 'hp', 'cat ba', 'do son', 'le chan', 'ngo quyen', 'thuy nguyen', 'hong bang'],
  'quang ninh': ['quang ninh', 'ha long', 'cam pha', 'uong bi', 'mong cai', 'dong trieu', 'van don', 'co to'],
  'bac ninh': ['bac ninh', 'tu son', 'thuan thanh', 'que vo', 'yen phong'],
  'hai duong': ['hai duong', 'chi linh', 'kinh mon', 'cam giang'],
  'hung yen': ['hung yen', 'my hao', 'van giang', 'khoai chau', 'ecopark'],
  'thai binh': ['thai binh', 'tien hai', 'kien xuong'],
  'nam dinh': ['nam dinh', 'giao thuy', 'hai hau'],
  'ninh binh': ['ninh binh', 'tam diep', 'trang an', 'hoa lu'],
  'ha nam': ['ha nam', 'phu ly', 'duy tien', 'kim bang'],
  'vinh phuc': ['vinh phuc', 'vinh yen', 'phuc yen', 'tam dao'],
  'phu tho': ['phu tho', 'viet tri', 'lam thao'],
  'bac giang': ['bac giang', 'viet yen', 'luc ngan'],
  'thai nguyen': ['thai nguyen', 'song cong', 'pho yen'],
  'lang son': ['lang son', 'dong dang', 'huu nghi'],
  'cao bang': ['cao bang', 'trung khanh'],
  'bac kan': ['bac kan', 'bac can'],
  'tuyen quang': ['tuyen quang', 'son duong', 'ham yen'],
  'ha giang': ['ha giang', 'dong van', 'meo vac'],
  'lao cai': ['lao cai', 'sa pa', 'sapa'],
  'yen bai': ['yen bai', 'nghia lo', 'mu cang chai'],
  'dien bien': ['dien bien', 'dien bien phu', 'muong lay'],
  'lai chau': ['lai chau', 'phong tho', 'than uyen'],
  'son la': ['son la', 'moc chau', 'mai son'],
  'hoa binh': ['hoa binh', 'luong son', 'mai chau'],

  // Miền Trung & Tây Nguyên (19)
  'thanh hoa': ['thanh hoa', 'sam son', 'bim son', 'nghi son'],
  'nghe an': ['nghe an', 'tp vinh', 'thanh pho vinh', 'vinh', 'cua lo', 'dien chau', 'thai hoa'],
  'ha tinh': ['ha tinh', 'ky anh', 'hong linh', 'vung ang'],
  'quang binh': ['quang binh', 'dong hoi', 'ba don', 'phong nha'],
  'quang tri': ['quang tri', 'dong ha', 'lao bao'],
  'thua thien hue': ['thua thien hue', 'tp hue', 'thanh pho hue', 'hue', 'phu bai', 'huong thuy', 'chan may'],
  'da nang': ['da nang', 'dn', 'hai chau', 'thanh khe', 'son tra', 'ngu hanh son', 'lien chieu', 'cam le', 'hoa vang'],
  'quang nam': ['quang nam', 'tam ky', 'hoi an', 'dien ban', 'chu lai', 'nui thanh'],
  'quang ngai': ['quang ngai', 'dung quat', 'duc pho', 'ly son'],
  'binh dinh': ['binh dinh', 'quy nhon', 'qui nhon', 'an nhon', 'hoai nhon'],
  'phu yen': ['phu yen', 'tuy hoa', 'song cau'],
  'khanh hoa': ['khanh hoa', 'nha trang', 'cam ranh', 'ninh hoa', 'van phong'],
  'ninh thuan': ['ninh thuan', 'phan rang thap cham', 'phan rang', 'thap cham'],
  'binh thuan': ['binh thuan', 'phan thiet', 'mui ne', 'la gi', 'tuy phong', 'ham thuan'],
  'kon tum': ['kon tum', 'ngoc hoi', 'mang den'],
  'gia lai': ['gia lai', 'pleiku', 'playku', 'an khe', 'ayun pa'],
  'dak lak': ['dak lak', 'dac lac', 'buon ma thuot', 'ban me thuot', 'buon ho', 'bmt'],
  'dak nong': ['dak nong', 'dac nong', 'gia nghia', 'cu jut'],
  'lam dong': ['lam dong', 'da lat', 'bao loc', 'duc trong', 'di linh'],

  // Miền Nam (19)
  'tp. ho chi minh': [
    'tp. ho chi minh', 'tp ho chi minh', 'ho chi minh', 'sai gon', 'tphcm',
    'tp hcm', 'hcm', 'sg', 'thu duc', 'binh thanh', 'tan binh', 'go vap',
    'phu nhuan', 'tan phu', 'binh tan', 'quan 1', 'quan 3', 'quan 7', 'cu chi',
  ],
  'binh duong': ['binh duong', 'thu dau mot', 'di an', 'thuan an', 'tan uyen', 'ben cat', 'song than'],
  'dong nai': ['dong nai', 'bien hoa', 'long khanh', 'long thanh', 'nhon trach', 'trang bom'],
  'ba ria vung tau': ['ba ria vung tau', 'vung tau', 'ba ria', 'phu my', 'con dao'],
  'binh phuoc': ['binh phuoc', 'dong xoai', 'chon thanh', 'phuoc long', 'binh long'],
  'tay ninh': ['tay ninh', 'trang bang', 'hoa thanh', 'moc bai'],
  'long an': ['long an', 'tan an', 'duc hoa', 'ben luc', 'can giuoc'],
  'tien giang': ['tien giang', 'my tho', 'go cong', 'cai lay'],
  'ben tre': ['ben tre', 'mo cay', 'ba tri'],
  'tra vinh': ['tra vinh', 'duyen hai'],
  'vinh long': ['vinh long', 'binh minh', 'long ho'],
  'dong thap': ['dong thap', 'cao lanh', 'sa dec', 'hong ngu'],
  'an giang': ['an giang', 'long xuyen', 'chau doc', 'tinh bien'],
  'kien giang': ['kien giang', 'rach gia', 'phu quoc', 'ha tien'],
  'can tho': ['can tho', 'tp can tho', 'tp ct', 'ninh kieu', 'cai rang', 'binh thuy', 'o mon'],
  'hau giang': ['hau giang', 'vi thanh', 'nga bay', 'long my'],
  'soc trang': ['soc trang', 'vinh chau', 'nga nam'],
  'bac lieu': ['bac lieu', 'gia rai'],
  'ca mau': ['ca mau', 'nam can', 'dat mui'],
};

export function normalizeGeoText(input: string): string {
  return removeAccents(input)
    .replace(/[-–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const SORTED_ALIASES: AliasEntry[] = Object.entries(ALIASES_BY_PROVINCE)
  .flatMap(([normalizedProvinceName, list]) =>
    list.map((phrase) => {
      const norm = normalizeGeoText(phrase);
      return {
        phrase: norm,
        normalizedProvinceName,
        allowFuzzy: norm.includes(' ') && norm.length >= 7,
      };
    }),
  )
  .filter((e) => e.phrase.length > 0)
  .sort((a, b) => b.phrase.length - a.phrase.length);

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 2) return 3;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  let curr = new Array<number>(n + 1).fill(0);
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function findMentionedProvincesOrdered(
  rawText: string,
  provinces: Province[],
): Province[] {
  const scanText = removeAccents(rawText).replace(/[-–—]/g, ' ');
  if (!scanText.trim() || provinces.length === 0) return [];

  const byNormName = new Map<string, Province>();
  for (const p of provinces) {
    byNormName.set(normalizeGeoText(p.name), p);
  }

  const candidates: MatchSpan[] = [];

  for (const entry of SORTED_ALIASES) {
    if (!byNormName.has(entry.normalizedProvinceName)) continue;
    const re = new RegExp(
      `(?<![a-z0-9])${escapeRegex(entry.phrase)}(?![a-z0-9])`,
      'g',
    );
    let m: RegExpExecArray | null;
    while ((m = re.exec(scanText)) !== null) {
      candidates.push({
        start: m.index,
        end: m.index + m[0].length,
        normalizedProvinceName: entry.normalizedProvinceName,
        exact: true,
      });
    }
  }

  for (const p of provinces) {
    const pn = normalizeGeoText(p.name);
    const re = new RegExp(`(?<![a-z0-9])${escapeRegex(pn)}(?![a-z0-9])`, 'g');
    let m: RegExpExecArray | null;
    while ((m = re.exec(scanText)) !== null) {
      candidates.push({
        start: m.index,
        end: m.index + m[0].length,
        normalizedProvinceName: pn,
        exact: true,
      });
    }
  }

  const tokens: TokenSpan[] = [];
  const tokRe = /[a-z0-9]+/g;
  let tm: RegExpExecArray | null;
  while ((tm = tokRe.exec(scanText)) !== null) {
    tokens.push({ word: tm[0], start: tm.index, end: tm.index + tm[0].length });
  }

  for (const entry of SORTED_ALIASES) {
    if (!entry.allowFuzzy || !byNormName.has(entry.normalizedProvinceName)) continue;
    const aliasWords = entry.phrase.split(' ');
    const k = aliasWords.length;
    if (k < 2 || entry.phrase.length < 7 || tokens.length < k) continue;

    for (let i = 0; i <= tokens.length - k; i++) {
      let contiguous = true;
      const parts: string[] = [];
      let totalDist = 0;
      for (let j = 0; j < k; j++) {
        if (j > 0 && tokens[i + j].start - tokens[i + j - 1].end > 3) {
          contiguous = false;
          break;
        }
        const tw = tokens[i + j].word;
        const aw = aliasWords[j];
        parts.push(tw);
        if (!tw || !aw || tw[0] !== aw[0]) {
          totalDist += 5;
          break;
        }
        totalDist += levenshtein(tw, aw);
        if (totalDist > 1) break;
      }
      if (!contiguous || totalDist !== 1) continue;
      if (FUZZY_STOPWORDS.has(parts.join(' '))) continue;
      candidates.push({
        start: tokens[i].start,
        end: tokens[i + k - 1].end,
        normalizedProvinceName: entry.normalizedProvinceName,
        exact: false,
      });
    }
  }

  if (candidates.length === 0) return [];

  candidates.sort((a, b) => {
    if (a.exact !== b.exact) return a.exact ? -1 : 1;
    const lenDiff = b.end - b.start - (a.end - a.start);
    if (lenDiff !== 0) return lenDiff;
    return a.start - b.start;
  });

  const claimed = new Array<boolean>(scanText.length).fill(false);
  const accepted: MatchSpan[] = [];
  for (const m of candidates) {
    let overlaps = false;
    for (let idx = m.start; idx < m.end; idx++) {
      if (claimed[idx]) {
        overlaps = true;
        break;
      }
    }
    if (!overlaps) {
      for (let idx = m.start; idx < m.end; idx++) claimed[idx] = true;
      accepted.push(m);
    }
  }

  accepted.sort((a, b) => a.start - b.start);
  const seen = new Set<string>();
  const ordered: Province[] = [];
  for (const m of accepted) {
    const prov = byNormName.get(m.normalizedProvinceName);
    if (prov && !seen.has(prov.id)) {
      seen.add(prov.id);
      ordered.push(prov);
    }
  }
  return ordered;
}
