export const reportTypes = {
  DAY: ['Tổng kết cuối ngày', 'Gửi tổng kết cuối ngày qua Zalo'],
  OFFICE: ['Văn phòng 3D', 'Gửi tình hình văn phòng 3D'],
  SALES: ['Đơn hàng & công nợ', 'Gửi báo cáo doanh thu qua Zalo'],
  STOCK: ['Tồn kho', 'Gửi cảnh báo tồn kho'],
  CASES: ['Hồ sơ & sự cố', 'Gửi hồ sơ quá hạn'],
  ATTENDANCE: ['Chấm công', 'Gửi chấm công hôm nay'],
  PAYOUT: ['Tình hình phát lương', 'Gửi tình hình phát lương nhân viên'],
  PAYROLL: ['Bảng lương nhân viên', 'Gửi bảng lương nhân viên qua Zalo'],
} as const;
export type ReportType = keyof typeof reportTypes;
export const salaryReport = (type: ReportType) => type==='PAYROLL' || type==='PAYOUT';

export function words(input:string){
  return input.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase()
    .replace(/[.,!?;:]/g,' ').replace(/\s+/g,' ').trim()
    .replace(/\b(?:gia lo|za lo|da lo|jalo)\b/g,'zalo')
    .replace(/\b(?:3 d|ba de)\b/g,'3d');
}
export function topic(q:string):ReportType|undefined {
  if (/\b(?:phat|chi|tra|thanh toan|quy|tong) luong\b/.test(q)) return 'PAYOUT';
  if (/\bluong\b/.test(q) && !/\b(?:so|chat|khoi|nang|luu|uoc|san) luong\b/.test(q)) return 'PAYROLL';
  if (/\b(?:cham cong|di muon|di tre|nghi phep|vang mat)\b/.test(q)) return 'ATTENDANCE';
  if (/\b(?:ton kho|kiem tra kho|het hang|sap het|linh kien|kho hang)\b/.test(q)) return 'STOCK';
  if (/\b(?:ho so|qua han|su co|canh bao|bao hanh)\b/.test(q)) return 'CASES';
  if (/\b(?:doanh thu|don hang|cong no|kinh doanh|bao gia|tien thu)\b/.test(q)) return 'SALES';
  if (/\b(?:tong ket|cuoi ngay|tong quan|tong hop|daily)\b/.test(q)) return 'DAY';
  if (/\b(?:van phong|3d|nhan su|khach hang|dang lam viec)\b/.test(q)) return 'OFFICE';
  if (/^(?:hay )?gui (?:ve |qua |len |den )?(?:bot )?zalo (?:bao cao|tong ket)(?: hom nay)?$/.test(q))return 'DAY';
  if (/^(?:gui |goi |hay gui |gui giup toi |gui cho toi )?(?:bao cao|\/report)(?: hom nay)?(?: (?:qua |ve |len |tren |den |cho )?(?:bot )?zalo)?(?: giup toi)?$/.test(q)) return 'DAY';
}
export function reportRequest(input:string){
  const q=words(input);
  const type=topic(q.replace(/ (?:giup toi|cho toi|nhe|di|ngay|voi)$/,''))??topic(q);
  if (/\bzalo\b/.test(q) && /\b(?:ket noi|cau hinh|mo cai dat)\b/.test(q) && !/\b(?:gui|goi)\b/.test(q)) return;
  const sending=/\b(?:gui|goi|chuyen qua zalo|nhan tin|bao ve zalo)\b/.test(q);
  if (/\b(?:goi hop|goi nhan vien|goi phong|goi khan)\b/.test(q) && !q.includes('zalo'))return;
  if (!sending && !/\bzalo\b/.test(q) && !/^(?:tong ket cuoi ngay|bang luong(?: nhan vien)?|phat luong(?: nhan vien)?)(?: thang .+)?$/.test(q)) return;
  if (!type && !/\bzalo\b/.test(q) && !/\bbao cao\b/.test(q)) return;
  if (/\b(?:khong|dung|huy|thoi|khoan|chua) (?:can |duoc )?(?:gui|goi|chuyen|phat|tra|chi)\b/.test(q)) return {error:'Đã bỏ qua yêu cầu. Chưa gửi tin nhắn.'};
  if (/\b(?:gui|goi) (?:tin nhan|loi nhan|ghi chu|noi dung)\b/.test(q))return {error:'Để gửi lời nhắn, hãy nói “Gửi tin nhắn qua Zalo” rồi đọc nội dung.'};
  if (!type || /\b(?:hom qua|ngay mai|tuan|quy(?! luong)|nam ngoai|loi nhuan|chi phi|tu ngay|den ngay)\b/.test(q)
      || (!salaryReport(type) && /\bthang\b/.test(q))) return {error:'Hãy chọn một báo cáo trong mục Báo cáo, ví dụ “Gửi tổng kết cuối ngày qua Zalo”.'};
  return {type,q};
}

export function payrollMonth(q:string,current:string){
  if (/\bthang (?:truoc|vua roi)\b/.test(q)){
    const [y,m]=current.split('-').map(Number);
    return new Date(Date.UTC(y,m-2,1)).toISOString().slice(0,7);
  }
  const spoken=['muoi hai','muoi mot','muoi','chin','tam','bay','sau','nam','tu','ba','hai','mot'];
  for(const [i,n] of spoken.entries()){
    const prefix='thang '+n;
    if(q.endsWith(prefix)||q.includes(prefix+' ')){q=q.replace(prefix,'thang '+(12-i));break;}
  }
  const match=q.match(/\b(?:thang )?(\d{1,2})(?:\s*(?:\/|-|nam| )\s*(\d{4}))?\b/);
  if(!match) return /\b(?:thang(?! nay)|nam)\b/.test(q)?null:current;
  const m=Number(match[1]);
  if(m<1 || m>12 || (!match[2] && /(?:nam|\/|-)\s*\d/.test(q)))return null;
  return (match[2] || current.slice(0,4))+'-'+String(m).padStart(2,'0');
}

export function noteText(input:string){
  const m=input.trim().match(/^(?:hãy\s+)?(?:gửi|gủi|gởi|gui)\s+(?:tin nhắn|tin nhan|lời nhắn|loi nhan|ghi chú|ghi chu)\s+(?:(?:qua|về|ve|đến|den|lên|len)\s+)?(?:bot\s+)?(?:za|gia|da)\s*l[oô]\b[\s,:.…-]*(?:(?:nội dung|noi dung)(?: là| la)?[\s,:.…-]*)?([\s\S]*)$/iu);
  return m?.[1]?.trim();
}

// Only an explicit, final microphone instruction can dispatch without a preview.
export function directSpeech(input:string){
  const q=words(input);
  if(!/^(?:(?:techpc|tro ly|ban|lam on|vui long|hay|toi muon) )*(?:gui|chuyen (?:qua|ve) zalo)\b/.test(q)
    && !/^(?:hãy )?gởi\s/i.test(input.trim()))return false;
  if(input.includes('?'))return false;
  if(noteText(input)!==undefined)return !/\b(?:dung gui|huy gui|thoi khong gui|khong gui nua|khoan gui)\b/.test(q);
  if(/\b(?:khong|dung|khoan|thoi|huy|chua|xem truoc|thu xem|huong dan|vi du|neu|duoc chua|hay chua|the nao|tai sao|lam sao|luc nao|cho ai|de sau|hen gio|ngay mai|sau khi|vao luc|hang ngay|mot lat|giup gi|duoc ko|ko|hay khong|nhom|tat ca moi nguoi|live)\b/.test(q))return false;
  if(/\b(?:cho (?!toi\b|minh\b)|den (?!zalo\b|bot zalo\b)|gui toi (?!zalo\b|bot zalo\b))/.test(q))return false;
  if(/\b(?:va|roi|sau do)\b/.test(q.replace(/\b(?:don hang va cong no|ho so va su co)\b/g,'')))return false;
  const requested=reportRequest(input);
  if(!requested?.type)return false;
  // A partial name or a misheard individual request must never expand to the entire payroll.
  if(salaryReport(requested.type)){
    if(/\b(?:cua|rieng|cho) (?!toi\b|minh\b|van phong 3d\b|nv\b)/.test(q)&& !/\b(?:phieu luong|luong cua|luong nhan vien)\b/.test(q))return false;
    if(/\b(?:gio|phut|truoc khi|nhac|mai|hom sau|du kien|sap toi)\b/.test(q))return false;
    if((q.match(/\bnv\s*-?\s*\d+\b/g)??[]).length>1)return false;
    if(requested.type==='PAYROLL' && !/\b(?:bang luong|phieu luong|luong nhan vien|luong nv)\b/.test(q))return false;
    if(/\b(?:chuyen tien|chuyen khoan|duyet luong|tinh luong|tao bang|lap bang|ghi nhan chi)\b/.test(q))return false;
  }
  return true;
}
