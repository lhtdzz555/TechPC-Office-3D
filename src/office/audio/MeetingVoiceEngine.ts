import type { Employee } from '@shared/types';

export interface EmployeeVoiceProfile {
  pitch: number;
  rate: number;
  preferredGender: 'male' | 'female';
  toneLabel: string;
}

const FEMALE_NAME_HINTS = ['female', 'nu', 'nữ', 'hoaimy', 'hoai my', 'linh', 'mai', 'an', 'google tiếng việt', 'microsoft hoaimy'];
const MALE_NAME_HINTS = ['male', 'nam', 'namminh', 'nam minh', 'microsoft namminh', 'minh', 'duc', 'tuan'];

function hashCode(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i++) {
    h = (h * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

/**
 * Generates a unique, natural voice profile (pitch, rate, gender preference)
 * tailored to each employee's code, gender, and role.
 */
export function getEmployeeVoiceProfile(emp: Pick<Employee, 'code' | 'gender' | 'departmentId'>): EmployeeVoiceProfile {
  const isFemale = emp.gender === 'Nữ';
  const seed = hashCode(emp.code);
  const spread = ((seed % 9) - 4) * 0.025; // -0.10 .. +0.10
  const rateSpread = ((seed % 5) - 2) * 0.025; // -0.05 .. +0.05

  if (emp.departmentId === 'ROOM_DIRECTOR' || emp.departmentId === 'ROOM_VICE_DIRECTOR') {
    return {
      pitch: isFemale ? 1.02 : 0.84 + (emp.departmentId === 'ROOM_DIRECTOR' ? -0.02 : 0.03),
      rate: 0.94,
      preferredGender: isFemale ? 'female' : 'male',
      toneLabel: 'Trầm ấm • Chỉ đạo',
    };
  }

  if (isFemale) {
    return {
      pitch: Math.min(1.32, Math.max(1.06, Number((1.16 + spread).toFixed(2)))),
      rate: Math.min(1.12, Math.max(0.92, Number((1.0 + rateSpread).toFixed(2)))),
      preferredGender: 'female',
      toneLabel: 'Trong trẻo • Rõ ràng',
    };
  }

  return {
    pitch: Math.min(1.0, Math.max(0.76, Number((0.89 + spread).toFixed(2)))),
    rate: Math.min(1.1, Math.max(0.92, Number((0.99 + rateSpread).toFixed(2)))),
    preferredGender: 'male',
    toneLabel: 'Điềm đạm • Dứt khoát',
  };
}

/**
 * Expands technical acronyms so Vietnamese TTS pronounces meeting lines naturally.
 */
export function formatSpokenVietnamese(text: string): string {
  return text
    .replace(/\bPSU\b/gi, 'nguồn máy tính')
    .replace(/\bGPU\b/gi, 'card đồ họa')
    .replace(/\bCPU\b/gi, 'vi xử lý')
    .replace(/\bRAM\b/gi, 'ram')
    .replace(/\bSSD\b/gi, 'ổ cứng ét ét đê')
    .replace(/\bCSKH\b/gi, 'chăm sóc khách hàng')
    .replace(/\bHR\b/gi, 'nhân sự')
    .replace(/\bQA\b/gi, 'kiểm thử chất lượng')
    .replace(/\bRMA\b/gi, 'bảo hành')
    .replace(/\bVIP\b/gi, 'víp')
    .replace(/\bPC-([0-9]+)\b/gi, 'hồ sơ pê xê $1')
    .replace(/\bSCEN-([0-9]+)\b/gi, 'kịch bản $1')
    .replace(/\bPC\b/g, 'pê xê')
    .replace(/\bNV-([0-9]+)\b/gi, 'nhân viên $1')
    .replace(/\s+/g, ' ')
    .trim();
}

function pickVietnameseVoice(
  voices: SpeechSynthesisVoice[],
  preferredGender: 'male' | 'female',
  code: string,
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const viVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('vi'));
  const pool = viVoices.length > 0 ? viVoices : voices;

  const hints = preferredGender === 'female' ? FEMALE_NAME_HINTS : MALE_NAME_HINTS;
  const matched = pool.filter((v) => {
    const n = v.name.toLowerCase();
    return hints.some((h) => n.includes(h));
  });

  if (matched.length > 0) {
    return matched[hashCode(code) % matched.length];
  }
  return pool[hashCode(code) % pool.length] ?? null;
}

class MeetingVoiceEngine {
  private lastKey = '';
  private currentSpeakerCode: string | null = null;

  public speakTurn(
    turnKey: string,
    emp: Pick<Employee, 'code' | 'fullName' | 'gender' | 'departmentId'>,
    text: string,
    options: { enabled: boolean; volume: number },
  ): void {
    if (!options.enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    if (!text.trim() || this.lastKey === turnKey) return;
    this.lastKey = turnKey;
    this.currentSpeakerCode = emp.code;

    const synth = window.speechSynthesis;
    try {
      // Cancel previous speaker cleanly so voices never overlap
      if (synth.speaking || synth.pending) {
        synth.cancel();
      }
      const profile = getEmployeeVoiceProfile(emp);
      const utterance = new SpeechSynthesisUtterance(formatSpokenVietnamese(text));
      utterance.lang = 'vi-VN';
      utterance.pitch = profile.pitch;
      utterance.rate = profile.rate;
      utterance.volume = Math.max(0.15, Math.min(1, options.volume));

      const voice = pickVietnameseVoice(synth.getVoices(), profile.preferredGender, emp.code);
      if (voice) {
        utterance.voice = voice;
      }

      utterance.onend = () => {
        if (this.currentSpeakerCode === emp.code) {
          this.currentSpeakerCode = null;
        }
      };
      utterance.onerror = () => {
        if (this.currentSpeakerCode === emp.code) {
          this.currentSpeakerCode = null;
        }
      };

      synth.speak(utterance);
    } catch {
      // Ignore browser autoplay restrictions gracefully
    }
  }

  public isSpeaking(): boolean {
    return Boolean(this.currentSpeakerCode);
  }

  public stop(): void {
    this.lastKey = '';
    this.currentSpeakerCode = null;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }

  public resetTurn(): void {
    this.lastKey = '';
  }
}

export const globalMeetingVoice = new MeetingVoiceEngine();
