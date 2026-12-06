// Tags read from a job's title, employer and location: seniority, kind of nonprofit and state.
/** Seniority, read from the job title (matches the advancement tiers). */
export const SENIORITY: { key: string; label: string; re: RegExp }[] = [
  { key: "exec", label: "Executive (VP, chief, president, executive director)", re: /\b(vice president|vice chancellor|chief\b|president\b|\bvp\b|\bsvp\b|executive director(?! of))/i },
  { key: "senior", label: "Senior leadership (AVP, senior or executive director)", re: /\b(associate vice|assistant vice|\bavp\b|senior director|executive director of|managing director|head of)/i },
  { key: "director", label: "Director", re: /\bdirector\b/i },
  { key: "mid", label: "Officer and manager", re: /\b(officer|manager|senior associate|specialist|strategist|writer|analyst|researcher|lead)\b/i },
  { key: "entry", label: "Entry level (coordinator, assistant, associate)", re: /\b(coordinator|assistant|associate|intern|fellow|representative|clerk|administrator)\b/i },
];
export const seniorityOf = (title: string) =>
  /\b(assistant|associate) director\b/i.test(title) && !/\b(vice|executive|senior)\b/i.test(title) ? "mid" : SENIORITY.find((x) => x.re.test(title))?.key ?? "mid";

/** Kind of organization, read from employer, title and summary. */
export const SECTORS: { key: string; label: string; re: RegExp }[] = [
  { key: "health", label: "Hospitals and health", re: /(hospital|health|medical|medicine|clinic|cancer|children's|nursing|hospice|healthcare)/i },
  { key: "higher", label: "Colleges and universities", re: /(university|college|community college|institute of technology|school of (law|medicine|business)|seminary)/i },
  { key: "k12", label: "K-12 and independent schools", re: /(\bschool\b|academy|prep\b|preparatory|day school|montessori)/i },
  { key: "arts", label: "Arts and culture", re: /(museum|symphony|orchestra|opera|theat(er|re)|ballet|arts?\b|library|zoo|aquarium|botanic|public (radio|media)|pbs|npr)/i },
  { key: "faith", label: "Faith-based", re: /(church|ministr|diocese|catholic|jewish|federation|lutheran|methodist|baptist|presbyterian|islamic|faith|synagogue|salvation army)/i },
  { key: "env", label: "Environment and conservation", re: /(conservancy|conservation|environment|wildlife|parks?\b|land trust|nature|ocean|climate|audubon)/i },
  { key: "human", label: "Human services and community", re: /(united way|ymca|ywca|habitat|food bank|shelter|homeless|boys & girls|big brothers|community|housing|family services|youth|senior|refugee|legal aid)/i },
  { key: "foundation", label: "Foundations and philanthropy", re: /(foundation|philanthrop|fund\b|trust\b)/i },
];
export const sectorOf = (text: string) => SECTORS.find((x) => x.re.test(text))?.key ?? "other";

const STATES: [string, string][] = [["AL","Alabama"],["AK","Alaska"],["AZ","Arizona"],["AR","Arkansas"],["CA","California"],["CO","Colorado"],["CT","Connecticut"],["DE","Delaware"],["DC","District of Columbia"],["FL","Florida"],["GA","Georgia"],["HI","Hawaii"],["ID","Idaho"],["IL","Illinois"],["IN","Indiana"],["IA","Iowa"],["KS","Kansas"],["KY","Kentucky"],["LA","Louisiana"],["ME","Maine"],["MD","Maryland"],["MA","Massachusetts"],["MI","Michigan"],["MN","Minnesota"],["MS","Mississippi"],["MO","Missouri"],["MT","Montana"],["NE","Nebraska"],["NV","Nevada"],["NH","New Hampshire"],["NJ","New Jersey"],["NM","New Mexico"],["NY","New York"],["NC","North Carolina"],["ND","North Dakota"],["OH","Ohio"],["OK","Oklahoma"],["OR","Oregon"],["PA","Pennsylvania"],["RI","Rhode Island"],["SC","South Carolina"],["SD","South Dakota"],["TN","Tennessee"],["TX","Texas"],["UT","Utah"],["VT","Vermont"],["VA","Virginia"],["WA","Washington"],["WV","West Virginia"],["WI","Wisconsin"],["WY","Wyoming"],["PR","Puerto Rico"]];
const BY_ABBR = new Map(STATES);
const BY_NAME = new Map(STATES.map(([a, n]) => [n.toLowerCase(), n]));
const CITIES: Record<string, string> = { boston: "Massachusetts", cambridge: "Massachusetts", "new york": "New York", "new york city": "New York", manhattan: "New York", brooklyn: "New York", chicago: "Illinois", "los angeles": "California", "san francisco": "California", "washington": "District of Columbia", "washington dc": "District of Columbia", philadelphia: "Pennsylvania", pittsburgh: "Pennsylvania", atlanta: "Georgia", athens: "Georgia", houston: "Texas", dallas: "Texas", austin: "Texas", "san antonio": "Texas", seattle: "Washington", denver: "Colorado", baltimore: "Maryland", nashville: "Tennessee", detroit: "Michigan", "ann arbor": "Michigan", minneapolis: "Minnesota", "st. louis": "Missouri", miami: "Florida", phoenix: "Arizona", portland: "Oregon", "new haven": "Connecticut", providence: "Rhode Island", "new orleans": "Louisiana", cleveland: "Ohio", columbus: "Ohio", cincinnati: "Ohio", charlotte: "North Carolina", durham: "North Carolina", "chapel hill": "North Carolina", richmond: "Virginia", "salt lake city": "Utah", indianapolis: "Indiana", milwaukee: "Wisconsin", madison: "Wisconsin", "kansas city": "Missouri", "las vegas": "Nevada", "san diego": "California", "oakland": "California", "berkeley": "California", "palo alto": "California", stanford: "California", "princeton": "New Jersey", "newark": "New Jersey", "honolulu": "Hawaii" };

/** US state (full name) or "Remote" from a free-text location such as "Atlanta, Georgia", "Austin, TX" or "Boston". */
export function stateOf(location: string): string {
  const l = location.trim();
  if (!l) return "";
  if (/remote|virtual|work from home/i.test(l)) return "Remote";
  // The part after the last comma names the state most often ("Kansas City, Missouri").
  const tail = l.split(",").slice(1).join(",").trim().toLowerCase();
  if (tail) for (const [name, full] of BY_NAME) if (tail.startsWith(name)) return full;
  const lower = l.toLowerCase();
  for (const [name, full] of BY_NAME) if (new RegExp(`\\b${name}\\b`).test(lower) && !(name === "washington" && /washington,?\s*(d\.?c|district)/i.test(l))) return full;
  const ab = /(?:,|\s)\s*([A-Z]{2})\b/.exec(l)?.[1];
  if (ab && BY_ABBR.has(ab)) return BY_ABBR.get(ab)!;
  const city = lower.split(/[,(\-]/)[0].replace(/\s+area$/, "").trim();
  return CITIES[city] ?? (/washington,?\s*d\.?c/i.test(l) ? "District of Columbia" : "");
}
