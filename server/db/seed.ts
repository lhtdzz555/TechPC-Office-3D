import { stations } from '../../shared/officeStations.js';
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { AppMode, CaseConfigItem, ComponentCategory, DepartmentId, PcSegment, UserRole } from '../../shared/types.js';
import { calculateEmployeePayroll } from '../../shared/payroll.js';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

const DEPARTMENTS: Array<{
  id: DepartmentId;
  code: string;
  name: string;
  shortLabel: string;
  head?: string;
  floorZone: string;
  capacity: number;
}> = [
  { id: 'ROOM_RECEPTION', code: 'LT', name: 'Sảnh lễ tân', shortLabel: 'Lễ tân', head: 'NV-003', floorZone: 'Trung tâm', capacity: 6 },
  { id: 'ROOM_SHOWROOM', code: 'SR', name: 'Showroom PC', shortLabel: 'Showroom PC', head: 'NV-005', floorZone: 'Đông Nam', capacity: 8 },
  { id: 'ROOM_SALES', code: 'KD', name: 'Phòng kinh doanh', shortLabel: 'Kinh doanh', head: 'NV-007', floorZone: 'Tây Trung', capacity: 6 },
  { id: 'ROOM_CSKH', code: 'CSKH', name: 'Phòng CSKH và bàn giao', shortLabel: 'CSKH & Bàn giao', head: 'NV-012', floorZone: 'Tây Nam', capacity: 6 },
  { id: 'ROOM_QUOTATION', code: 'BG', name: 'Phòng báo giá', shortLabel: 'Báo giá', head: 'NV-015', floorZone: 'Tây', capacity: 3 },
  { id: 'ROOM_ACCOUNTING', code: 'KT', name: 'Phòng kế toán', shortLabel: 'Kế toán', head: 'NV-017', floorZone: 'Tây Bắc', capacity: 3 },
  { id: 'ROOM_HR', code: 'NS', name: 'Phòng nhân sự và tiền lương', shortLabel: 'Nhân sự', head: 'NV-019', floorZone: 'Tây Bắc', capacity: 3 },
  { id: 'ROOM_DIRECTOR', code: 'GD', name: 'Phòng giám đốc', shortLabel: 'Giám đốc', head: 'NV-001', floorZone: 'Bắc', capacity: 4 },
  { id: 'ROOM_VICE_DIRECTOR', code: 'PGD', name: 'Phòng phó giám đốc', shortLabel: 'Phó giám đốc', head: 'NV-002', floorZone: 'Bắc', capacity: 3 },
  { id: 'ROOM_MEETING', code: 'PH', name: 'Phòng họp', shortLabel: 'Phòng họp', floorZone: 'Bắc', capacity: 12 },
  { id: 'ROOM_TECH', code: 'KTH', name: 'Phòng kỹ thuật', shortLabel: 'Kỹ thuật', head: 'NV-020', floorZone: 'Đông Bắc', capacity: 4 },
  { id: 'ROOM_WAREHOUSE', code: 'KHO', name: 'Kho linh kiện', shortLabel: 'Kho linh kiện', head: 'NV-023', floorZone: 'Đông Bắc', capacity: 5 },
  { id: 'ROOM_ASSEMBLY', code: 'LR', name: 'Phòng lắp ráp và kiểm thử', shortLabel: 'Lắp ráp', head: 'NV-026', floorZone: 'Đông Trung', capacity: 4 },
  { id: 'ROOM_WARRANTY', code: 'BH', name: 'Phòng bảo hành', shortLabel: 'Bảo hành', head: 'NV-029', floorZone: 'Đông', capacity: 4 },
  { id: 'ROOM_LOUNGE', code: 'NN', name: 'Khu nghỉ ngơi nhân viên', shortLabel: 'Khu nghỉ ngơi', floorZone: 'Tây', capacity: 8 },
  { id: 'ROOM_PANTRY', code: 'PT', name: 'Pantry và khu cà phê', shortLabel: 'Pantry & Cà phê', floorZone: 'Tây Trung', capacity: 8 },
];

interface EmployeeSeed {
  code: string;
  fullName: string;
  gender: 'Nam' | 'Nữ';
  roleTitle: string;
  rbacRole: UserRole;
  departmentId: DepartmentId;
  seatX: number;
  seatZ: number;
  seatRotY: number;
  outfitTop: string;
  outfitBottom: string;
  tie?: string;
  hairStyle: 'short' | 'parted' | 'bob' | 'bun';
  glasses?: boolean;
  baseSalary: number;
  allowance: number;
  kpiScore: number;
  currentTask: string;
}

const EMPLOYEES_30: EmployeeSeed[] = [
  // Giám đốc (1)
  { code: 'NV-001', fullName: 'Lưu Hoàng Thái', gender: 'Nam', roleTitle: 'Giám đốc điều hành', rbacRole: 'DIRECTOR', ...stations['NV-001'], outfitTop: '#1E293B', outfitBottom: '#0F172A', tie: '#2563EB', hairStyle: 'parted', baseSalary: 48000000, allowance: 6000000, kpiScore: 98, currentTask: 'Điều hành chiến lược & duyệt báo giá lớn' },
  // Phó giám đốc (1)
  { code: 'NV-002', fullName: 'Tạ Quang Sơn', gender: 'Nam', roleTitle: 'Phó giám đốc vận hành', rbacRole: 'VICE_DIRECTOR', ...stations['NV-002'], outfitTop: '#1E3A5F', outfitBottom: '#0F172A', tie: '#06B6D4', hairStyle: 'short', glasses: true, baseSalary: 38000000, allowance: 4500000, kpiScore: 96, currentTask: 'Giám sát quy trình kỹ thuật & chuỗi cung ứng' },
  // Lễ tân (2)
  { code: 'NV-003', fullName: 'Nguyễn Minh Thư', gender: 'Nữ', roleTitle: 'Trưởng nhóm Lễ tân', rbacRole: 'CSKH', ...stations['NV-003'], outfitTop: '#1D4ED8', outfitBottom: '#1E293B', hairStyle: 'bun', baseSalary: 11500000, allowance: 1200000, kpiScore: 93, currentTask: 'Đón tiếp khách hàng & phân luồng tư vấn' },
  { code: 'NV-004', fullName: 'Trần Ngọc Lan', gender: 'Nữ', roleTitle: 'Nhân viên Lễ tân', rbacRole: 'CSKH', ...stations['NV-004'], outfitTop: '#1D4ED8', outfitBottom: '#1E293B', hairStyle: 'bob', baseSalary: 10500000, allowance: 1000000, kpiScore: 89, currentTask: 'Check-in khách đặt lịch & điều phối sofa chờ' },
  // Showroom (2)
  { code: 'NV-005', fullName: 'Phạm Quốc Bảo', gender: 'Nam', roleTitle: 'Chuyên viên Showroom', rbacRole: 'SALES', ...stations['NV-005'], outfitTop: '#0F172A', outfitBottom: '#334155', tie: '#06B6D4', hairStyle: 'short', baseSalary: 14500000, allowance: 1500000, kpiScore: 91, currentTask: 'Giới thiệu PC Gaming RGB mẫu tại Showroom' },
  { code: 'NV-006', fullName: 'Lê Thảo Vy', gender: 'Nữ', roleTitle: 'Tư vấn viên Showroom', rbacRole: 'SALES', ...stations['NV-006'], outfitTop: '#0F172A', outfitBottom: '#334155', hairStyle: 'parted', baseSalary: 13500000, allowance: 1400000, kpiScore: 88, currentTask: 'Trải nghiệm màn hình 4K & cấu hình mẫu' },
  // Kinh doanh (5)
  { code: 'NV-007', fullName: 'Nguyễn Văn Long', gender: 'Nam', roleTitle: 'Trưởng phòng Kinh doanh', rbacRole: 'SALES', ...stations['NV-007'], outfitTop: '#1E3A8A', outfitBottom: '#1E293B', tie: '#38BDF8', hairStyle: 'parted', glasses: true, baseSalary: 22000000, allowance: 2500000, kpiScore: 95, currentTask: 'Tư vấn cấu hình PC Gaming & Dựng video' },
  { code: 'NV-008', fullName: 'Đỗ Hoàng Nam', gender: 'Nam', roleTitle: 'Chuyên viên Kinh doanh', rbacRole: 'SALES', ...stations['NV-008'], outfitTop: '#1E40AF', outfitBottom: '#1E293B', hairStyle: 'short', baseSalary: 15000000, allowance: 1500000, kpiScore: 90, currentTask: 'Chăm sóc khách hàng doanh nghiệp' },
  { code: 'NV-009', fullName: 'Vũ Thị Hà My', gender: 'Nữ', roleTitle: 'Chuyên viên Kinh doanh', rbacRole: 'SALES', ...stations['NV-009'], outfitTop: '#1E40AF', outfitBottom: '#1E293B', hairStyle: 'bob', baseSalary: 14500000, allowance: 1500000, kpiScore: 87, currentTask: 'Tư vấn cấu hình Streamer & Creator' },
  { code: 'NV-010', fullName: 'Bùi Tuấn Kiệt', gender: 'Nam', roleTitle: 'Chuyên viên Kinh doanh', rbacRole: 'SALES', ...stations['NV-010'], outfitTop: '#1E40AF', outfitBottom: '#1E293B', hairStyle: 'short', baseSalary: 14000000, allowance: 1400000, kpiScore: 86, currentTask: 'Tư vấn nâng cấp GPU & nguồn PC' },
  { code: 'NV-011', fullName: 'Hoàng Gia Hân', gender: 'Nữ', roleTitle: 'Chuyên viên Kinh doanh', rbacRole: 'SALES', ...stations['NV-011'], outfitTop: '#1E40AF', outfitBottom: '#1E293B', hairStyle: 'bun', glasses: true, baseSalary: 14200000, allowance: 1400000, kpiScore: 89, currentTask: 'Theo dõi chốt đơn & hợp đồng khách VIP' },
  // CSKH và bàn giao (3)
  { code: 'NV-012', fullName: 'Trần Thị Mai', gender: 'Nữ', roleTitle: 'Trưởng nhóm CSKH', rbacRole: 'CSKH', ...stations['NV-012'], outfitTop: '#0369A1', outfitBottom: '#1E293B', hairStyle: 'bun', baseSalary: 16500000, allowance: 1800000, kpiScore: 94, currentTask: 'Điều phối bàn giao máy & khảo sát hài lòng' },
  { code: 'NV-013', fullName: 'Lê Quang Huy', gender: 'Nam', roleTitle: 'Chuyên viên Bàn giao', rbacRole: 'CSKH', ...stations['NV-013'], outfitTop: '#0369A1', outfitBottom: '#1E293B', hairStyle: 'short', baseSalary: 13000000, allowance: 1300000, kpiScore: 91, currentTask: 'Kiểm tra ngoại quan & bàn giao PC cho khách' },
  { code: 'NV-014', fullName: 'Ngô Phương Anh', gender: 'Nữ', roleTitle: 'Chuyên viên CSKH', rbacRole: 'CSKH', ...stations['NV-014'], outfitTop: '#0369A1', outfitBottom: '#1E293B', hairStyle: 'bob', baseSalary: 12500000, allowance: 1200000, kpiScore: 88, currentTask: 'Kích hoạt bảo hành điện tử & hỗ trợ sau bán' },
  // Báo giá (2)
  { code: 'NV-015', fullName: 'Phan Thanh Tùng', gender: 'Nam', roleTitle: 'Chuyên viên Báo giá', rbacRole: 'SALES', ...stations['NV-015'], outfitTop: '#2563EB', outfitBottom: '#1E293B', hairStyle: 'parted', glasses: true, baseSalary: 16000000, allowance: 1600000, kpiScore: 92, currentTask: 'Lập báo giá tối ưu ngân sách & biên lợi nhuận' },
  { code: 'NV-016', fullName: 'Đinh Ngọc Ánh', gender: 'Nữ', roleTitle: 'Chuyên viên Báo giá', rbacRole: 'SALES', ...stations['NV-016'], outfitTop: '#2563EB', outfitBottom: '#1E293B', hairStyle: 'bun', baseSalary: 15000000, allowance: 1500000, kpiScore: 90, currentTask: 'Đối chiếu phiên bản báo giá & xuất PDF' },
  // Kế toán (2)
  { code: 'NV-017', fullName: 'Võ Thị Kim Chi', gender: 'Nữ', roleTitle: 'Kế toán trưởng', rbacRole: 'ACCOUNTING', ...stations['NV-017'], outfitTop: '#334155', outfitBottom: '#0F172A', hairStyle: 'bun', glasses: true, baseSalary: 23000000, allowance: 2500000, kpiScore: 96, currentTask: 'Kiểm soát công nợ, thu chi & bảng lương tháng' },
  { code: 'NV-018', fullName: 'Nguyễn Hữu Phước', gender: 'Nam', roleTitle: 'Kế toán thanh toán', rbacRole: 'ACCOUNTING', ...stations['NV-018'], outfitTop: '#334155', outfitBottom: '#0F172A', hairStyle: 'short', baseSalary: 15500000, allowance: 1500000, kpiScore: 91, currentTask: 'Xác nhận thanh toán đơn hàng & xuất hóa đơn' },
  // Nhân sự (1)
  { code: 'NV-019', fullName: 'Trương Bảo Ngọc', gender: 'Nữ', roleTitle: 'Trưởng phòng Nhân sự', rbacRole: 'HR', ...stations['NV-019'], outfitTop: '#0F766E', outfitBottom: '#1E293B', hairStyle: 'parted', baseSalary: 21000000, allowance: 2200000, kpiScore: 94, currentTask: 'Tổng hợp chấm công, KPI & tính lương 30 nhân sự' },
  // Kỹ thuật (3)
  { code: 'NV-020', fullName: 'Đặng Minh Đức', gender: 'Nam', roleTitle: 'Kỹ sư trưởng Phần cứng', rbacRole: 'TECH', ...stations['NV-020'], outfitTop: '#1E293B', outfitBottom: '#0F172A', tie: '#06B6D4', hairStyle: 'short', glasses: true, baseSalary: 22500000, allowance: 2200000, kpiScore: 97, currentTask: 'Kiểm tra 13 tiêu chí tương thích & hiệu năng AI/3D' },
  { code: 'NV-021', fullName: 'Lý Hoàng Phúc', gender: 'Nam', roleTitle: 'Kỹ thuật viên Phần cứng', rbacRole: 'TECH', ...stations['NV-021'], outfitTop: '#1E293B', outfitBottom: '#0F172A', hairStyle: 'parted', baseSalary: 16500000, allowance: 1600000, kpiScore: 92, currentTask: 'Đo clearance tản nhiệt, công suất PSU & BIOS' },
  { code: 'NV-022', fullName: 'Cao Thành Đạt', gender: 'Nam', roleTitle: 'Kỹ thuật viên Kiểm định', rbacRole: 'TECH', ...stations['NV-022'], outfitTop: '#1E293B', outfitBottom: '#0F172A', hairStyle: 'short', baseSalary: 15500000, allowance: 1500000, kpiScore: 89, currentTask: 'Benchmark Blender & kiểm thử tản nước AIO' },
  // Kho (3)
  { code: 'NV-023', fullName: 'Nguyễn Trọng Nghĩa', gender: 'Nam', roleTitle: 'Trưởng kho linh kiện', rbacRole: 'WAREHOUSE', ...stations['NV-023'], outfitTop: '#1E3A5F', outfitBottom: '#334155', hairStyle: 'short', baseSalary: 17000000, allowance: 1800000, kpiScore: 93, currentTask: 'Kiểm soát giữ hàng & xuất kho theo mã hồ sơ' },
  { code: 'NV-024', fullName: 'Phạm Văn Tiến', gender: 'Nam', roleTitle: 'Nhân viên Kho', rbacRole: 'WAREHOUSE', ...stations['NV-024'], outfitTop: '#1E3A5F', outfitBottom: '#334155', hairStyle: 'short', baseSalary: 13000000, allowance: 1300000, kpiScore: 88, currentTask: 'Nhập lô GPU/SSD mới & dán tem mã SKU' },
  { code: 'NV-025', fullName: 'Trịnh Quốc Dũng', gender: 'Nam', roleTitle: 'Nhân viên Kho', rbacRole: 'WAREHOUSE', ...stations['NV-025'], outfitTop: '#1E3A5F', outfitBottom: '#334155', hairStyle: 'parted', baseSalary: 12800000, allowance: 1300000, kpiScore: 87, currentTask: 'Soạn linh kiện đẩy xe sang phòng Lắp ráp' },
  // Lắp ráp (3)
  { code: 'NV-026', fullName: 'Huỳnh Tấn Phát', gender: 'Nam', roleTitle: 'Tổ trưởng Lắp ráp', rbacRole: 'TECH', ...stations['NV-026'], outfitTop: '#0F172A', outfitBottom: '#1E293B', tie: '#2563EB', hairStyle: 'short', baseSalary: 18000000, allowance: 1800000, kpiScore: 95, currentTask: 'Lắp ráp hoàn thiện PC workstation & đi dây' },
  { code: 'NV-027', fullName: 'Lâm Gia Bảo', gender: 'Nam', roleTitle: 'Kỹ thuật viên Lắp ráp', rbacRole: 'TECH', ...stations['NV-027'], outfitTop: '#0F172A', outfitBottom: '#1E293B', hairStyle: 'parted', baseSalary: 14800000, allowance: 1500000, kpiScore: 91, currentTask: 'Lắp tản nhiệt nước AIO 360mm & stress test' },
  { code: 'NV-028', fullName: 'Mai Đức Thắng', gender: 'Nam', roleTitle: 'Kỹ thuật viên Kiểm thử', rbacRole: 'TECH', ...stations['NV-028'], outfitTop: '#0F172A', outfitBottom: '#1E293B', hairStyle: 'short', glasses: true, baseSalary: 14500000, allowance: 1500000, kpiScore: 90, currentTask: 'Chạy OCCT, FurMark & kiểm tra nhiệt độ 30 phút' },
  // Bảo hành (2)
  { code: 'NV-029', fullName: 'Vương Đình Khôi', gender: 'Nam', roleTitle: 'Trưởng nhóm Bảo hành', rbacRole: 'TECH', ...stations['NV-029'], outfitTop: '#334155', outfitBottom: '#0F172A', hairStyle: 'parted', baseSalary: 16000000, allowance: 1600000, kpiScore: 92, currentTask: 'Tiếp nhận RMA & chuẩn đoán lỗi phần cứng' },
  { code: 'NV-030', fullName: 'Đoàn Thị Thanh Tâm', gender: 'Nữ', roleTitle: 'Chuyên viên Bảo hành', rbacRole: 'CSKH', ...stations['NV-030'], outfitTop: '#334155', outfitBottom: '#0F172A', hairStyle: 'bun', baseSalary: 13500000, allowance: 1400000, kpiScore: 89, currentTask: 'Xử lý bảo hành hãng & trả máy cho khách' },
];

const SUPPLIERS = [
  { code: 'NCC-01', name: 'Viễn Sơn Distribution', contactName: 'Nguyễn Minh Tuấn', phone: '02838221100', email: 'sales@vienson.vn', address: 'Quận 1, TP.HCM', rating: 4.9 },
  { code: 'NCC-02', name: 'Thủy Linh Tech', contactName: 'Lê Thu Hà', phone: '02437339988', email: 'b2b@thuylinh.vn', address: 'Đống Đa, Hà Nội', rating: 4.8 },
  { code: 'NCC-03', name: 'Minh Thông ICT', contactName: 'Trần Quốc Hưng', phone: '02839104455', email: 'partner@minhthong.vn', address: 'Quận 3, TP.HCM', rating: 4.7 },
  { code: 'NCC-04', name: 'KTC Display & Peripherals', contactName: 'Phạm Hoàng Long', phone: '02835112233', email: 'supply@ktc-vn.com', address: 'Tân Bình, TP.HCM', rating: 4.8 },
];

interface ComponentSeed {
  sku: string;
  name: string;
  category: ComponentCategory;
  brand: string;
  model: string;
  specs: Record<string, unknown>;
  costPrice: number;
  sellPrice: number;
  stockQty: number;
  minStock: number;
  warrantyMonths: number;
  supplierIndex: number;
  segments: PcSegment[];
}

const COMPONENTS_52: ComponentSeed[] = [
  // CPU (7)
  { sku: 'CPU-I5-14600K', name: 'Intel Core i5-14600K (14C/20T, 5.3GHz)', category: 'CPU', brand: 'Intel', model: 'Core i5-14600K', specs: { socket: 'LGA1700', tdpWatts: 125, isVerified: true }, costPrice: 6800000, sellPrice: 7890000, stockQty: 14, minStock: 4, warrantyMonths: 36, supplierIndex: 0, segments: ['GAMING', 'STREAMER', 'PROGRAMMING'] },
  { sku: 'CPU-I7-14700K', name: 'Intel Core i7-14700K (20C/28T, 5.6GHz)', category: 'CPU', brand: 'Intel', model: 'Core i7-14700K', specs: { socket: 'LGA1700', tdpWatts: 185, isVerified: true }, costPrice: 9500000, sellPrice: 10990000, stockQty: 10, minStock: 3, warrantyMonths: 36, supplierIndex: 0, segments: ['VIDEO_EDITING', 'GRAPHICS_BLENDER', 'GAMING'] },
  { sku: 'CPU-U7-265K', name: 'Intel Core Ultra 7 265K (20C/20T)', category: 'CPU', brand: 'Intel', model: 'Core Ultra 7 265K', specs: { socket: 'LGA1851', tdpWatts: 165, isVerified: true }, costPrice: 9900000, sellPrice: 11490000, stockQty: 6, minStock: 2, warrantyMonths: 36, supplierIndex: 0, segments: ['AI_WORKSTATION', 'VIDEO_EDITING'] },
  { sku: 'CPU-R5-7600X', name: 'AMD Ryzen 5 7600X (6C/12T, 5.3GHz)', category: 'CPU', brand: 'AMD', model: 'Ryzen 5 7600X', specs: { socket: 'AM5', tdpWatts: 105, isVerified: true }, costPrice: 4950000, sellPrice: 5790000, stockQty: 15, minStock: 4, warrantyMonths: 36, supplierIndex: 1, segments: ['GAMING', 'OFFICE', 'PROGRAMMING'] },
  { sku: 'CPU-R7-7800X3D', name: 'AMD Ryzen 7 7800X3D (8C/16T, 3D V-Cache)', category: 'CPU', brand: 'AMD', model: 'Ryzen 7 7800X3D', specs: { socket: 'AM5', tdpWatts: 120, isVerified: true }, costPrice: 9200000, sellPrice: 10690000, stockQty: 9, minStock: 3, warrantyMonths: 36, supplierIndex: 1, segments: ['GAMING', 'STREAMER'] },
  { sku: 'CPU-R9-9950X', name: 'AMD Ryzen 9 9950X (16C/32T, 5.7GHz)', category: 'CPU', brand: 'AMD', model: 'Ryzen 9 9950X', specs: { socket: 'AM5', tdpWatts: 170, biosMinVersion: 'AGESA 1.2.0.0', isVerified: true }, costPrice: 15200000, sellPrice: 17490000, stockQty: 5, minStock: 2, warrantyMonths: 36, supplierIndex: 1, segments: ['AI_WORKSTATION', 'GRAPHICS_BLENDER', 'VIDEO_EDITING'] },
  { sku: 'CPU-R5-5600', name: 'AMD Ryzen 5 5600 (6C/12T, AM4)', category: 'CPU', brand: 'AMD', model: 'Ryzen 5 5600', specs: { socket: 'AM4', tdpWatts: 65, isVerified: true }, costPrice: 2550000, sellPrice: 3090000, stockQty: 18, minStock: 5, warrantyMonths: 36, supplierIndex: 1, segments: ['OFFICE', 'UPGRADE', 'GAMING'] },

  // GPU (7)
  { sku: 'GPU-RTX5060TI-16G', name: 'NVIDIA GeForce RTX 5060 Ti 16GB GDDR7', category: 'GPU', brand: 'NVIDIA', model: 'RTX 5060 Ti 16GB', specs: { gpuLengthMm: 278, tdpWatts: 180, recommendedPsuWatts: 650, requiredPowerConnectors: '12V-2x6', isVerified: true }, costPrice: 12200000, sellPrice: 13990000, stockQty: 11, minStock: 4, warrantyMonths: 36, supplierIndex: 0, segments: ['GAMING', 'STREAMER', 'UPGRADE'] },
  { sku: 'GPU-RTX4070S-12G', name: 'NVIDIA GeForce RTX 4070 Super 12GB', category: 'GPU', brand: 'NVIDIA', model: 'RTX 4070 Super', specs: { gpuLengthMm: 305, tdpWatts: 220, recommendedPsuWatts: 700, requiredPowerConnectors: '12V-2x6', isVerified: true }, costPrice: 15900000, sellPrice: 17890000, stockQty: 8, minStock: 3, warrantyMonths: 36, supplierIndex: 0, segments: ['GAMING', 'GRAPHICS_BLENDER', 'VIDEO_EDITING'] },
  { sku: 'GPU-RTX4080S-16G', name: 'NVIDIA GeForce RTX 4080 Super 16GB', category: 'GPU', brand: 'NVIDIA', model: 'RTX 4080 Super', specs: { gpuLengthMm: 342, tdpWatts: 320, recommendedPsuWatts: 850, requiredPowerConnectors: '12V-2x6', isVerified: true }, costPrice: 25800000, sellPrice: 28990000, stockQty: 4, minStock: 2, warrantyMonths: 36, supplierIndex: 0, segments: ['AI_WORKSTATION', 'GRAPHICS_BLENDER', 'VIDEO_EDITING'] },
  { sku: 'GPU-RTX4060-8G', name: 'NVIDIA GeForce RTX 4060 8GB OC', category: 'GPU', brand: 'NVIDIA', model: 'RTX 4060 8GB', specs: { gpuLengthMm: 242, tdpWatts: 115, recommendedPsuWatts: 550, requiredPowerConnectors: '8-pin', isVerified: true }, costPrice: 7100000, sellPrice: 8190000, stockQty: 16, minStock: 5, warrantyMonths: 36, supplierIndex: 1, segments: ['GAMING', 'OFFICE', 'UPGRADE'] },
  { sku: 'GPU-RX7800XT-16G', name: 'AMD Radeon RX 7800 XT 16GB', category: 'GPU', brand: 'AMD', model: 'RX 7800 XT', specs: { gpuLengthMm: 315, tdpWatts: 263, recommendedPsuWatts: 700, requiredPowerConnectors: '2x8-pin', isVerified: true }, costPrice: 12900000, sellPrice: 14690000, stockQty: 6, minStock: 2, warrantyMonths: 36, supplierIndex: 1, segments: ['GAMING', 'GRAPHICS_BLENDER'] },
  { sku: 'GPU-ARC-B580-12G', name: 'Intel Arc B580 Limited Edition 12GB', category: 'GPU', brand: 'Intel', model: 'Arc B580 12GB', specs: { gpuLengthMm: 272, tdpWatts: 190, recommendedPsuWatts: 600, requiredPowerConnectors: '8-pin', isVerified: true }, costPrice: 6800000, sellPrice: 7890000, stockQty: 7, minStock: 3, warrantyMonths: 36, supplierIndex: 2, segments: ['VIDEO_EDITING', 'PROGRAMMING', 'GAMING'] },
  { sku: 'GPU-RTX5090-32G', name: 'NVIDIA GeForce RTX 5090 32GB Founders (Đặt trước)', category: 'GPU', brand: 'NVIDIA', model: 'RTX 5090 32GB', specs: { gpuLengthMm: 358, tdpWatts: 575, recommendedPsuWatts: 1000, requiredPowerConnectors: '12V-2x6', isVerified: true }, costPrice: 54000000, sellPrice: 61900000, stockQty: 0, minStock: 1, warrantyMonths: 36, supplierIndex: 0, segments: ['AI_WORKSTATION'] },

  // Mainboard (7)
  { sku: 'MB-Z790-ATX-D5', name: 'ASUS TUF GAMING Z790-PLUS WIFI DDR5', category: 'MAINBOARD', brand: 'ASUS', model: 'TUF Z790-PLUS D5', specs: { socket: 'LGA1700', chipset: 'Z790', ramType: 'DDR5', formFactor: 'ATX', m2Slots: 4, sataPorts: 4, isVerified: true }, costPrice: 5400000, sellPrice: 6290000, stockQty: 9, minStock: 3, warrantyMonths: 36, supplierIndex: 1, segments: ['GAMING', 'VIDEO_EDITING', 'GRAPHICS_BLENDER'] },
  { sku: 'MB-B760M-D4', name: 'MSI PRO B760M-A WIFI DDR4', category: 'MAINBOARD', brand: 'MSI', model: 'PRO B760M-A D4', specs: { socket: 'LGA1700', chipset: 'B760', ramType: 'DDR4', formFactor: 'mATX', m2Slots: 2, sataPorts: 4, isVerified: true }, costPrice: 3100000, sellPrice: 3690000, stockQty: 14, minStock: 4, warrantyMonths: 36, supplierIndex: 0, segments: ['OFFICE', 'GAMING', 'UPGRADE'] },
  { sku: 'MB-B760M-D5', name: 'Gigabyte B760M AORUS ELITE AX DDR5', category: 'MAINBOARD', brand: 'Gigabyte', model: 'B760M AORUS D5', specs: { socket: 'LGA1700', chipset: 'B760', ramType: 'DDR5', formFactor: 'mATX', m2Slots: 2, sataPorts: 4, isVerified: true }, costPrice: 3800000, sellPrice: 4490000, stockQty: 12, minStock: 3, warrantyMonths: 36, supplierIndex: 2, segments: ['GAMING', 'STREAMER', 'PROGRAMMING'] },
  { sku: 'MB-Z890-ATX-D5', name: 'MSI MAG Z890 TOMAHAWK WIFI (LGA1851)', category: 'MAINBOARD', brand: 'MSI', model: 'MAG Z890 Tomahawk', specs: { socket: 'LGA1851', chipset: 'Z890', ramType: 'DDR5', formFactor: 'ATX', m2Slots: 4, sataPorts: 4, isVerified: true }, costPrice: 6700000, sellPrice: 7790000, stockQty: 6, minStock: 2, warrantyMonths: 36, supplierIndex: 0, segments: ['AI_WORKSTATION', 'VIDEO_EDITING'] },
  { sku: 'MB-B650M-D5', name: 'MSI MAG B650M MORTAR WIFI (AM5 DDR5)', category: 'MAINBOARD', brand: 'MSI', model: 'B650M Mortar', specs: { socket: 'AM5', chipset: 'B650', ramType: 'DDR5', formFactor: 'mATX', m2Slots: 2, sataPorts: 6, biosNote: 'Hỗ trợ Ryzen 9000 từ BIOS 7D76vAD', isVerified: true }, costPrice: 4300000, sellPrice: 4990000, stockQty: 11, minStock: 3, warrantyMonths: 36, supplierIndex: 1, segments: ['GAMING', 'PROGRAMMING', 'STREAMER'] },
  { sku: 'MB-X670E-ATX-D5', name: 'ASUS ROG STRIX X670E-F GAMING WIFI', category: 'MAINBOARD', brand: 'ASUS', model: 'ROG X670E-F', specs: { socket: 'AM5', chipset: 'X670E', ramType: 'DDR5', formFactor: 'ATX', m2Slots: 4, sataPorts: 4, biosNote: 'Flashback sẵn sàng cho Ryzen 9000', isVerified: true }, costPrice: 8600000, sellPrice: 9890000, stockQty: 5, minStock: 2, warrantyMonths: 36, supplierIndex: 1, segments: ['AI_WORKSTATION', 'GRAPHICS_BLENDER'] },
  { sku: 'MB-B550M-D4', name: 'ASUS PRIME B550M-A WIFI II (AM4 DDR4)', category: 'MAINBOARD', brand: 'ASUS', model: 'PRIME B550M-A', specs: { socket: 'AM4', chipset: 'B550', ramType: 'DDR4', formFactor: 'mATX', m2Slots: 2, sataPorts: 4, isVerified: true }, costPrice: 2350000, sellPrice: 2790000, stockQty: 15, minStock: 4, warrantyMonths: 36, supplierIndex: 2, segments: ['OFFICE', 'UPGRADE'] },

  // RAM (5)
  { sku: 'RAM-D5-32G-6000', name: 'Corsair Vengeance RGB 32GB (2x16GB) DDR5 6000MHz', category: 'RAM', brand: 'Corsair', model: 'Vengeance D5 32GB', specs: { ramType: 'DDR5', ramCapacityGb: 32, ramSpeedMhz: 6000, isVerified: true }, costPrice: 2650000, sellPrice: 3190000, stockQty: 20, minStock: 6, warrantyMonths: 36, supplierIndex: 2, segments: ['GAMING', 'STREAMER', 'PROGRAMMING'] },
  { sku: 'RAM-D5-64G-6000', name: 'G.Skill Trident Z5 Neo 64GB (2x32GB) DDR5 6000MHz', category: 'RAM', brand: 'G.Skill', model: 'Trident Z5 64GB', specs: { ramType: 'DDR5', ramCapacityGb: 64, ramSpeedMhz: 6000, isVerified: true }, costPrice: 5100000, sellPrice: 5890000, stockQty: 10, minStock: 3, warrantyMonths: 36, supplierIndex: 1, segments: ['AI_WORKSTATION', 'GRAPHICS_BLENDER', 'VIDEO_EDITING'] },
  { sku: 'RAM-D4-16G-3200', name: 'Kingston Fury Beast 16GB (2x8GB) DDR4 3200MHz', category: 'RAM', brand: 'Kingston', model: 'Fury Beast 16GB D4', specs: { ramType: 'DDR4', ramCapacityGb: 16, ramSpeedMhz: 3200, isVerified: true }, costPrice: 920000, sellPrice: 1150000, stockQty: 25, minStock: 6, warrantyMonths: 36, supplierIndex: 2, segments: ['OFFICE', 'UPGRADE'] },
  { sku: 'RAM-D4-32G-3600', name: 'Kingston Fury Beast 32GB (2x16GB) DDR4 3600MHz', category: 'RAM', brand: 'Kingston', model: 'Fury Beast 32GB D4', specs: { ramType: 'DDR4', ramCapacityGb: 32, ramSpeedMhz: 3600, isVerified: true }, costPrice: 1750000, sellPrice: 2090000, stockQty: 16, minStock: 4, warrantyMonths: 36, supplierIndex: 2, segments: ['GAMING', 'UPGRADE', 'PROGRAMMING'] },
  { sku: 'RAM-D5-16G-5600', name: 'Crucial Pro 16GB DDR5 5600MHz', category: 'RAM', brand: 'Crucial', model: 'Pro 16GB D5', specs: { ramType: 'DDR5', ramCapacityGb: 16, ramSpeedMhz: 5600, isVerified: true }, costPrice: 1250000, sellPrice: 1550000, stockQty: 12, minStock: 4, warrantyMonths: 36, supplierIndex: 0, segments: ['OFFICE', 'PROGRAMMING'] },

  // SSD (4)
  { sku: 'SSD-NVME-1TB-G4', name: 'Samsung 990 EVO Plus 1TB NVMe Gen4', category: 'SSD', brand: 'Samsung', model: '990 EVO Plus 1TB', specs: { storageInterface: 'NVME_GEN4', isVerified: true }, costPrice: 1850000, sellPrice: 2250000, stockQty: 24, minStock: 6, warrantyMonths: 60, supplierIndex: 0, segments: ['GAMING', 'OFFICE', 'STREAMER', 'UPGRADE'] },
  { sku: 'SSD-NVME-2TB-G4', name: 'WD Black SN850X 2TB NVMe Gen4', category: 'SSD', brand: 'WD', model: 'SN850X 2TB', specs: { storageInterface: 'NVME_GEN4', isVerified: true }, costPrice: 3650000, sellPrice: 4290000, stockQty: 14, minStock: 4, warrantyMonths: 60, supplierIndex: 1, segments: ['VIDEO_EDITING', 'GRAPHICS_BLENDER', 'GAMING'] },
  { sku: 'SSD-NVME-2TB-G5', name: 'Crucial T700 2TB NVMe PCIe Gen5', category: 'SSD', brand: 'Crucial', model: 'T700 2TB Gen5', specs: { storageInterface: 'NVME_GEN5', isVerified: true }, costPrice: 5400000, sellPrice: 6390000, stockQty: 6, minStock: 2, warrantyMonths: 60, supplierIndex: 0, segments: ['AI_WORKSTATION', 'VIDEO_EDITING'] },
  { sku: 'SSD-SATA-1TB', name: 'Kingston A400 960GB SATA III 2.5"', category: 'SSD', brand: 'Kingston', model: 'A400 960GB', specs: { storageInterface: 'SATA', isVerified: true }, costPrice: 1250000, sellPrice: 1550000, stockQty: 18, minStock: 5, warrantyMonths: 36, supplierIndex: 2, segments: ['OFFICE', 'UPGRADE'] },

  // HDD (2)
  { sku: 'HDD-WD-2TB', name: 'WD Blue 2TB 7200RPM SATA III', category: 'HDD', brand: 'WD', model: 'WD20EZBX 2TB', specs: { storageInterface: 'SATA', isVerified: true }, costPrice: 1380000, sellPrice: 1690000, stockQty: 15, minStock: 4, warrantyMonths: 24, supplierIndex: 2, segments: ['OFFICE', 'VIDEO_EDITING'] },
  { sku: 'HDD-SG-4TB', name: 'Seagate IronWolf 4TB NAS/Workstation', category: 'HDD', brand: 'Seagate', model: 'IronWolf 4TB', specs: { storageInterface: 'SATA', isVerified: true }, costPrice: 2750000, sellPrice: 3290000, stockQty: 9, minStock: 3, warrantyMonths: 36, supplierIndex: 2, segments: ['VIDEO_EDITING', 'AI_WORKSTATION', 'GRAPHICS_BLENDER'] },

  // PSU (4)
  { sku: 'PSU-650W-BRZ', name: 'MSI MAG A650BN 650W 80 Plus Bronze', category: 'PSU', brand: 'MSI', model: 'MAG A650BN', specs: { psuWattage: 650, powerConnectors: '2x8-pin', isVerified: true }, costPrice: 1180000, sellPrice: 1450000, stockQty: 18, minStock: 5, warrantyMonths: 60, supplierIndex: 0, segments: ['OFFICE', 'GAMING', 'UPGRADE'] },
  { sku: 'PSU-750W-ATX31', name: 'Corsair RM750e 750W Gold ATX 3.1 (12V-2x6)', category: 'PSU', brand: 'Corsair', model: 'RM750e ATX3.1', specs: { psuWattage: 750, powerConnectors: '12V-2x6 + 3x8-pin', isVerified: true }, costPrice: 2350000, sellPrice: 2790000, stockQty: 14, minStock: 4, warrantyMonths: 84, supplierIndex: 2, segments: ['GAMING', 'STREAMER', 'GRAPHICS_BLENDER'] },
  { sku: 'PSU-850W-ATX31', name: 'Super Flower Leadex VII 850W Gold ATX 3.1', category: 'PSU', brand: 'Super Flower', model: 'Leadex VII 850W', specs: { psuWattage: 850, powerConnectors: '12V-2x6 + 4x8-pin', isVerified: true }, costPrice: 3150000, sellPrice: 3690000, stockQty: 10, minStock: 3, warrantyMonths: 120, supplierIndex: 1, segments: ['GRAPHICS_BLENDER', 'VIDEO_EDITING', 'AI_WORKSTATION'] },
  { sku: 'PSU-1000W-PLT', name: 'Seasonic Vertex PX-1000 Platinum ATX 3.1', category: 'PSU', brand: 'Seasonic', model: 'Vertex PX-1000', specs: { psuWattage: 1000, powerConnectors: '12V-2x6 + 5x8-pin', isVerified: true }, costPrice: 5200000, sellPrice: 5990000, stockQty: 5, minStock: 2, warrantyMonths: 120, supplierIndex: 1, segments: ['AI_WORKSTATION'] },

  // Case (4)
  { sku: 'CASE-ATX-FLOW', name: 'NZXT H7 Flow Tempered Glass (ATX, Max GPU 400mm)', category: 'CASE', brand: 'NZXT', model: 'H7 Flow', specs: { formFactor: 'ATX', supportedFormFactors: ['ATX', 'mATX', 'ITX'], maxGpuLengthMm: 400, maxCoolerHeightMm: 185, supportedRadiatorsMm: [240, 280, 360], isVerified: true }, costPrice: 2450000, sellPrice: 2990000, stockQty: 12, minStock: 3, warrantyMonths: 24, supplierIndex: 2, segments: ['GAMING', 'VIDEO_EDITING', 'GRAPHICS_BLENDER', 'STREAMER'] },
  { sku: 'CASE-MATX-COMP', name: 'ASUS Prime AP201 Mesh (mATX, Max GPU 338mm)', category: 'CASE', brand: 'ASUS', model: 'AP201 Mesh', specs: { formFactor: 'mATX', supportedFormFactors: ['mATX', 'ITX'], maxGpuLengthMm: 338, maxCoolerHeightMm: 170, supportedRadiatorsMm: [240, 360], isVerified: true }, costPrice: 1550000, sellPrice: 1890000, stockQty: 14, minStock: 4, warrantyMonths: 24, supplierIndex: 1, segments: ['OFFICE', 'PROGRAMMING', 'GAMING'] },
  { sku: 'CASE-SFF-MINI', name: 'DeepCool CH160 Mini-ITX Compact (Max GPU 305mm)', category: 'CASE', brand: 'DeepCool', model: 'CH160 ITX', specs: { formFactor: 'ITX', supportedFormFactors: ['ITX'], maxGpuLengthMm: 305, maxCoolerHeightMm: 172, supportedRadiatorsMm: [120], isVerified: true }, costPrice: 1250000, sellPrice: 1590000, stockQty: 6, minStock: 2, warrantyMonths: 24, supplierIndex: 2, segments: ['OFFICE', 'PROGRAMMING'] },
  { sku: 'CASE-EATX-PRO', name: 'Lian Li O11D EVO XL Full-Tower (E-ATX, Max GPU 460mm)', category: 'CASE', brand: 'Lian Li', model: 'O11D EVO XL', specs: { formFactor: 'E-ATX', supportedFormFactors: ['E-ATX', 'ATX', 'mATX', 'ITX'], maxGpuLengthMm: 460, maxCoolerHeightMm: 167, supportedRadiatorsMm: [240, 280, 360, 420], isVerified: true }, costPrice: 4600000, sellPrice: 5490000, stockQty: 4, minStock: 2, warrantyMonths: 24, supplierIndex: 0, segments: ['AI_WORKSTATION', 'STREAMER'] },

  // Air Cooler (3)
  { sku: 'COOL-AIR-DUAL', name: 'Thermalright Peerless Assassin 120 SE ARGB (155mm)', category: 'AIR_COOLER', brand: 'Thermalright', model: 'PA120 SE', specs: { coolerType: 'AIR', coolerHeightMm: 155, isVerified: true }, costPrice: 750000, sellPrice: 950000, stockQty: 20, minStock: 5, warrantyMonths: 24, supplierIndex: 2, segments: ['GAMING', 'PROGRAMMING', 'OFFICE'] },
  { sku: 'COOL-AIR-SINGLE', name: 'ID-COOLING SE-214-XT ARGB (150mm)', category: 'AIR_COOLER', brand: 'ID-COOLING', model: 'SE-214-XT', specs: { coolerType: 'AIR', coolerHeightMm: 150, isVerified: true }, costPrice: 360000, sellPrice: 490000, stockQty: 26, minStock: 6, warrantyMonths: 24, supplierIndex: 2, segments: ['OFFICE', 'UPGRADE'] },
  { sku: 'COOL-AIR-BIG', name: 'Noctua NH-D15 chromax.black (165mm)', category: 'AIR_COOLER', brand: 'Noctua', model: 'NH-D15 Black', specs: { coolerType: 'AIR', coolerHeightMm: 165, isVerified: true }, costPrice: 2350000, sellPrice: 2790000, stockQty: 7, minStock: 2, warrantyMonths: 72, supplierIndex: 1, segments: ['GRAPHICS_BLENDER', 'AI_WORKSTATION'] },

  // Liquid Cooler (2)
  { sku: 'COOL-AIO-240', name: 'DeepCool LS520 SE 240mm ARGB AIO', category: 'LIQUID_COOLER', brand: 'DeepCool', model: 'LS520 SE 240', specs: { coolerType: 'AIO', radiatorSizeMm: 240, isVerified: true }, costPrice: 1750000, sellPrice: 2150000, stockQty: 12, minStock: 3, warrantyMonths: 36, supplierIndex: 2, segments: ['GAMING', 'STREAMER'] },
  { sku: 'COOL-AIO-360', name: 'Corsair iCUE H150i Elite LCD XT 360mm AIO', category: 'LIQUID_COOLER', brand: 'Corsair', model: 'H150i LCD 360', specs: { coolerType: 'AIO', radiatorSizeMm: 360, isVerified: true }, costPrice: 4650000, sellPrice: 5490000, stockQty: 8, minStock: 2, warrantyMonths: 60, supplierIndex: 0, segments: ['VIDEO_EDITING', 'GRAPHICS_BLENDER', 'AI_WORKSTATION'] },

  // Fan (2)
  { sku: 'FAN-KIT3-120', name: 'Lian Li UNI FAN SL120 V2 (Bộ 3 quạt ARGB)', category: 'FAN', brand: 'Lian Li', model: 'SL120 V2 Pack 3', specs: { isVerified: true }, costPrice: 1750000, sellPrice: 2150000, stockQty: 15, minStock: 4, warrantyMonths: 24, supplierIndex: 0, segments: ['GAMING', 'STREAMER'] },
  { sku: 'FAN-140-PWM', name: 'Arctic P14 PWM PST (Quạt 140mm)', category: 'FAN', brand: 'Arctic', model: 'P14 PWM', specs: { isVerified: true }, costPrice: 210000, sellPrice: 290000, stockQty: 22, minStock: 6, warrantyMonths: 72, supplierIndex: 1, segments: ['GRAPHICS_BLENDER', 'AI_WORKSTATION'] },

  // Monitor (3)
  { sku: 'MON-27-2K-180', name: 'LG UltraGear 27GS75Q 27" QHD 180Hz IPS', category: 'MONITOR', brand: 'LG', model: '27GS75Q-B', specs: { isVerified: true }, costPrice: 5600000, sellPrice: 6490000, stockQty: 4, minStock: 6, warrantyMonths: 24, supplierIndex: 3, segments: ['GAMING', 'STREAMER'] },
  { sku: 'MON-32-4K-PRO', name: 'ASUS ProArt PA329CV 32" 4K UHD 100% sRGB', category: 'MONITOR', brand: 'ASUS', model: 'ProArt PA329CV', specs: { isVerified: true }, costPrice: 14200000, sellPrice: 16490000, stockQty: 5, minStock: 2, warrantyMonths: 36, supplierIndex: 3, segments: ['GRAPHICS_BLENDER', 'VIDEO_EDITING'] },
  { sku: 'MON-24-FHD-100', name: 'Dell S2425H 24" Full HD 100Hz IPS', category: 'MONITOR', brand: 'Dell', model: 'S2425H', specs: { isVerified: true }, costPrice: 2650000, sellPrice: 3190000, stockQty: 14, minStock: 5, warrantyMonths: 36, supplierIndex: 3, segments: ['OFFICE', 'PROGRAMMING'] },

  // Peripheral (4)
  { sku: 'PERI-KB-MECH', name: 'Keychron K2 Pro QMK/VIA Wireless Mechanical', category: 'PERIPHERAL', brand: 'Keychron', model: 'K2 Pro', specs: { isVerified: true }, costPrice: 1850000, sellPrice: 2290000, stockQty: 12, minStock: 4, warrantyMonths: 12, supplierIndex: 3, segments: ['PROGRAMMING', 'OFFICE', 'GAMING'] },
  { sku: 'PERI-MOUSE-WL', name: 'Logitech G Pro X Superlight 2 Wireless', category: 'PERIPHERAL', brand: 'Logitech', model: 'GPX Superlight 2', specs: { isVerified: true }, costPrice: 2750000, sellPrice: 3290000, stockQty: 7, minStock: 8, warrantyMonths: 24, supplierIndex: 3, segments: ['GAMING', 'STREAMER'] },
  { sku: 'PERI-STREAM-KIT', name: 'Elgato Wave:3 Mic + Facecam FullHD Streaming Kit', category: 'PERIPHERAL', brand: 'Elgato', model: 'Streamer Kit', specs: { isVerified: true }, costPrice: 5400000, sellPrice: 6390000, stockQty: 6, minStock: 2, warrantyMonths: 24, supplierIndex: 3, segments: ['STREAMER'] },
  { sku: 'PERI-OEM-TEST', name: 'Card mở rộng PCIe Capture (Chưa xác minh specs)', category: 'PERIPHERAL', brand: 'OEM', model: 'Capture GenX', specs: { isVerified: false }, costPrice: 1900000, sellPrice: 2490000, stockQty: 4, minStock: 2, warrantyMonths: 12, supplierIndex: 3, segments: ['STREAMER'] },
];

const CUSTOMERS_8 = [
  { code: 'KH-001', fullName: 'Nguyễn Minh Khang', phone: '0909123451', email: 'khang.nguyen@gmail.com', segment: 'VIDEO_EDITING', requirement: 'PC Gaming 4K & Dựng video Premiere / DaVinci', budget: 48000000, tier: 'VIP', outfitTop: '#334155', outfitBottom: '#0F172A', status: 'IN_CONSULTATION', notes: 'Ưu tiên tản nước 360mm chạy êm' },
  { code: 'KH-002', fullName: 'CTY Kiến Trúc Minh Phát', phone: '0908334455', email: 'it@minhphat-arch.vn', segment: 'GRAPHICS_BLENDER', requirement: 'Workstation Render Blender & Lumion', budget: 60000000, tier: 'ENTERPRISE', outfitTop: '#1E293B', outfitBottom: '#0F172A', status: 'ACTIVE', notes: 'Xuất hóa đơn VAT công ty' },
  { code: 'KH-003', fullName: 'Lê Bảo Trâm (Streamer)', phone: '0912778899', email: 'tramle.live@gmail.com', segment: 'STREAMER', requirement: 'PC Stream Game + Mic & Webcam trọn bộ', budget: 42000000, tier: 'VIP', outfitTop: '#7C3AED', outfitBottom: '#1E293B', status: 'ACTIVE', notes: 'Case kính RGB đẹp để lên hình' },
  { code: 'KH-004', fullName: 'Phạm Đức Anh', phone: '0933556677', email: 'ducanh.dev@gmail.com', segment: 'UPGRADE', requirement: 'Nâng cấp GPU RTX 5060 Ti + Nguồn ATX 3.1', budget: 19000000, tier: 'STANDARD', outfitTop: '#0369A1', outfitBottom: '#1E293B', status: 'WAITING', notes: 'Mang thùng máy cũ đến lắp trực tiếp' },
  { code: 'KH-005', fullName: 'Trần Hoàng Việt', phone: '0977112233', email: 'viet.ai@techlab.vn', segment: 'AI_WORKSTATION', requirement: 'Máy trạm AI Local LLM / PyTorch 64GB RAM', budget: 75000000, tier: 'ENTERPRISE', outfitTop: '#0F766E', outfitBottom: '#0F172A', status: 'ACTIVE', notes: 'Cần nguồn Platinum 1000W ổn định 24/7' },
  { code: 'KH-006', fullName: 'Võ Ngọc Linh', phone: '0988445566', email: 'linh.vo@office.vn', segment: 'OFFICE', requirement: 'Bộ PC văn phòng kế toán + màn hình 24"', budget: 16000000, tier: 'STANDARD', outfitTop: '#BE185D', outfitBottom: '#1E293B', status: 'COMPLETED', notes: 'Nhận máy trong ngày' },
  { code: 'KH-007', fullName: 'Đặng Quốc Cường', phone: '0903667788', email: 'cuong.dq@gmail.com', segment: 'GAMING', requirement: 'PC Gaming 2K 180Hz mượt mọi game AAA', budget: 35000000, tier: 'STANDARD', outfitTop: '#B45309', outfitBottom: '#1E293B', status: 'WARRANTY', notes: 'Đã mua trước đó, ghé kiểm tra bảo hành định kỳ' },
  { code: 'KH-008', fullName: 'Bùi Thị Thu Thảo', phone: '0918990011', email: 'thao.bui@studio.vn', segment: 'PROGRAMMING', requirement: 'PC Lập trình Full-stack & Docker đa luồng', budget: 28000000, tier: 'STANDARD', outfitTop: '#4338CA', outfitBottom: '#1E293B', status: 'ACTIVE', notes: 'Cần nhiều RAM và SSD tốc độ cao' },
];

const SCENARIO_TEMPLATES = [
  { code: 'PC-001', name: 'Gaming và dựng video 4K', description: 'Tư vấn PC Gaming + Render Premiere trọn quy trình từ Lễ tân -> Bàn giao', category: 'CORE', segment: 'VIDEO_EDITING', defaultBudget: 48000000, targetDepartment: 'ROOM_SALES', suggestedStage: 'SALES_CONSULTING', presetSkus: ['CPU-I7-14700K', 'GPU-RTX4070S-12G', 'MB-Z790-ATX-D5', 'RAM-D5-32G-6000', 'SSD-NVME-2TB-G4', 'PSU-850W-ATX31', 'CASE-ATX-FLOW', 'COOL-AIO-360'] },
  { code: 'PC-002', name: 'Đồ họa và Blender Workstation', description: 'Kiểm tra kỹ thuật 13 tiêu chí cấu hình Render Blender 64GB RAM', category: 'CORE', segment: 'GRAPHICS_BLENDER', defaultBudget: 60000000, targetDepartment: 'ROOM_TECH', suggestedStage: 'TECH_COMPAT_CHECK', presetSkus: ['CPU-R9-9950X', 'GPU-RTX4080S-16G', 'MB-X670E-ATX-D5', 'RAM-D5-64G-6000', 'SSD-NVME-2TB-G4', 'PSU-850W-ATX31', 'CASE-ATX-FLOW', 'COOL-AIO-360'] },
  { code: 'PC-003', name: 'Streamer Studio Setup', description: 'Lập báo giá & phê duyệt combo PC Streamer kèm Mic/Webcam', category: 'CORE', segment: 'STREAMER', defaultBudget: 42000000, targetDepartment: 'ROOM_QUOTATION', suggestedStage: 'QUOTATION_CREATED', presetSkus: ['CPU-R7-7800X3D', 'GPU-RTX5060TI-16G', 'MB-B650M-D5', 'RAM-D5-32G-6000', 'SSD-NVME-1TB-G4', 'PSU-750W-ATX31', 'CASE-ATX-FLOW', 'COOL-AIO-240', 'PERI-STREAM-KIT'] },
  { code: 'PC-004', name: 'Nâng cấp PC Gaming hiện hữu', description: 'Nâng cấp GPU RTX 5060 Ti + Nguồn ATX 3.1 tại Lắp ráp', category: 'CORE', segment: 'UPGRADE', defaultBudget: 19000000, targetDepartment: 'ROOM_ASSEMBLY', suggestedStage: 'ASSEMBLY_IN_PROGRESS', presetSkus: ['GPU-RTX5060TI-16G', 'PSU-750W-ATX31'] },
  { code: 'OUT_OF_STOCK', name: 'Kịch bản: Hết hàng linh kiện', description: 'Khách chọn RTX 5090 hết kho — Kho cảnh báo và đề xuất RTX 4080 Super thay thế', category: 'EXCEPTION', segment: 'AI_WORKSTATION', defaultBudget: 75000000, targetDepartment: 'ROOM_WAREHOUSE', suggestedStage: 'WAREHOUSE_STOCK_CHECK', presetSkus: ['CPU-R9-9950X', 'GPU-RTX5090-32G', 'MB-X670E-ATX-D5', 'RAM-D5-64G-6000', 'SSD-NVME-2TB-G5', 'PSU-1000W-PLT', 'CASE-EATX-PRO', 'COOL-AIO-360'] },
  { code: 'OVER_BUDGET', name: 'Kịch bản: Vượt ngân sách khách hàng', description: 'Cấu hình đề xuất vượt ngân sách 15% — Báo giá điều chỉnh phương án tối ưu', category: 'EXCEPTION', segment: 'GAMING', defaultBudget: 25000000, targetDepartment: 'ROOM_QUOTATION', suggestedStage: 'QUOTATION_CREATED', presetSkus: ['CPU-I7-14700K', 'GPU-RTX4070S-12G', 'MB-Z790-ATX-D5', 'RAM-D5-32G-6000', 'SSD-NVME-1TB-G4', 'PSU-750W-ATX31', 'CASE-ATX-FLOW', 'COOL-AIR-DUAL'] },
  { code: 'INCOMPATIBLE_PARTS', name: 'Kịch bản: Linh kiện không tương thích', description: 'Kỹ thuật phát hiện RAM DDR4 lắp trên Mainboard DDR5 & Case quá ngắn cho GPU', category: 'EXCEPTION', segment: 'GAMING', defaultBudget: 32000000, targetDepartment: 'ROOM_TECH', suggestedStage: 'TECH_COMPAT_CHECK', presetSkus: ['CPU-I5-14600K', 'MB-B760M-D5', 'RAM-D4-32G-3600', 'GPU-RTX4080S-16G', 'CASE-SFF-MINI', 'PSU-650W-BRZ', 'COOL-AIR-DUAL'] },
  { code: 'PART_REPLACEMENT', name: 'Kịch bản: Thay thế linh kiện tương đương', description: 'Đề xuất đổi linh kiện sẵn kho khi mã gốc hết hoặc không vừa kích thước', category: 'EXCEPTION', segment: 'PROGRAMMING', defaultBudget: 28000000, targetDepartment: 'ROOM_TECH', suggestedStage: 'TECH_COMPAT_CHECK', presetSkus: ['CPU-R5-7600X', 'MB-B650M-D5', 'RAM-D5-32G-6000', 'GPU-RTX4060-8G', 'SSD-NVME-1TB-G4', 'PSU-650W-BRZ', 'CASE-MATX-COMP', 'COOL-AIR-DUAL'] },
  { code: 'ORDER_CANCELLED', name: 'Kịch bản: Khách hàng hủy đơn', description: 'Giải phóng toàn bộ linh kiện đã giữ kho và ghi nhận audit log', category: 'EXCEPTION', segment: 'OFFICE', defaultBudget: 16000000, targetDepartment: 'ROOM_CSKH', suggestedStage: 'CANCELLED', presetSkus: ['CPU-R5-5600', 'MB-B550M-D4', 'RAM-D4-16G-3200', 'SSD-SATA-1TB', 'PSU-650W-BRZ', 'CASE-MATX-COMP', 'COOL-AIR-SINGLE'] },
  { code: 'QA_FAILED', name: 'Kịch bản: Máy không đạt kiểm thử QA', description: 'Nhiệt độ CPU vượt ngưỡng khi stress test — chuyển kỹ thuật xử lý keo tản nhiệt/AIO', category: 'EXCEPTION', segment: 'VIDEO_EDITING', defaultBudget: 48000000, targetDepartment: 'ROOM_ASSEMBLY', suggestedStage: 'QA_TESTING', presetSkus: ['CPU-I7-14700K', 'GPU-RTX4070S-12G', 'MB-Z790-ATX-D5', 'RAM-D5-32G-6000', 'SSD-NVME-2TB-G4', 'PSU-750W-ATX31', 'CASE-ATX-FLOW', 'COOL-AIR-SINGLE'] },
  { code: 'WARRANTY_RMA', name: 'Kịch bản: Tiếp nhận bảo hành RMA', description: 'Khách mang PC đến phòng Bảo hành kiểm tra nguồn/GPU định kỳ', category: 'EXCEPTION', segment: 'GAMING', defaultBudget: 35000000, targetDepartment: 'ROOM_WARRANTY', suggestedStage: 'WARRANTY_RMA', presetSkus: ['CPU-R7-7800X3D', 'GPU-RTX4070S-12G', 'MB-B650M-D5', 'RAM-D5-32G-6000', 'PSU-750W-ATX31', 'CASE-ATX-FLOW', 'COOL-AIO-240'] },
  { code: 'TASK_OVERDUE', name: 'Kịch bản: Nhiệm vụ quá hạn P0', description: 'Hồ sơ quá hạn giao máy kích hoạt cảnh báo P0 trên Dashboard & Zalo', category: 'EXCEPTION', segment: 'GRAPHICS_BLENDER', defaultBudget: 55000000, targetDepartment: 'ROOM_DIRECTOR', suggestedStage: 'PENDING_APPROVAL', presetSkus: ['CPU-I7-14700K', 'GPU-RTX4070S-12G', 'MB-Z790-ATX-D5', 'RAM-D5-64G-6000', 'SSD-NVME-2TB-G4', 'PSU-850W-ATX31', 'CASE-ATX-FLOW', 'COOL-AIO-360'] },
];

export function seedDatabase(db: DatabaseSync, mode: AppMode): void {
  const existingUsers = db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number };
  if (existingUsers.c > 0) return;

  const nowIso = new Date().toISOString();

  // 1. Seed Users (passwords hashed with scrypt + salt)
  const insertUser = db.prepare(`
    INSERT INTO users (username, password_hash, employee_code, full_name, role, department_id, is_active, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?)
  `);
  const defaultUsers: Array<{ u: string; p: string; code: string; name: string; role: UserRole; dept: DepartmentId }> = [
    { u: 'admin', p: 'Admin@123', code: 'NV-001', name: 'Lưu Hoàng Thái (Admin)', role: 'ADMIN', dept: 'ROOM_DIRECTOR' },
    { u: 'director', p: 'TechPC@123', code: 'NV-001', name: 'Lưu Hoàng Thái', role: 'DIRECTOR', dept: 'ROOM_DIRECTOR' },
    { u: 'vicedirector', p: 'TechPC@123', code: 'NV-002', name: 'Tạ Quang Sơn', role: 'VICE_DIRECTOR', dept: 'ROOM_VICE_DIRECTOR' },
    { u: 'sales', p: 'TechPC@123', code: 'NV-007', name: 'Nguyễn Văn Long', role: 'SALES', dept: 'ROOM_SALES' },
    { u: 'tech', p: 'TechPC@123', code: 'NV-020', name: 'Đặng Minh Đức', role: 'TECH', dept: 'ROOM_TECH' },
    { u: 'warehouse', p: 'TechPC@123', code: 'NV-023', name: 'Nguyễn Trọng Nghĩa', role: 'WAREHOUSE', dept: 'ROOM_WAREHOUSE' },
    { u: 'accounting', p: 'TechPC@123', code: 'NV-017', name: 'Võ Thị Kim Chi', role: 'ACCOUNTING', dept: 'ROOM_ACCOUNTING' },
    { u: 'hr', p: 'TechPC@123', code: 'NV-019', name: 'Trương Bảo Ngọc', role: 'HR', dept: 'ROOM_HR' },
    { u: 'cskh', p: 'TechPC@123', code: 'NV-012', name: 'Trần Thị Mai', role: 'CSKH', dept: 'ROOM_CSKH' },
  ];
  for (const usr of defaultUsers) {
    insertUser.run(usr.u, hashPassword(usr.p), usr.code, usr.name, usr.role, usr.dept, nowIso);
  }

  // 2. Seed 16 Departments
  const insertDept = db.prepare(`
    INSERT INTO departments (id, code, name, short_label, head_employee_code, floor_zone, capacity, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
  `);
  for (const d of DEPARTMENTS) {
    insertDept.run(d.id, d.code, d.name, d.shortLabel, d.head ?? null, d.floorZone, d.capacity);
  }

  // 3. Seed 30 Employees
  const insertEmp = db.prepare(`
    INSERT INTO employees (
      code, full_name, gender, role_title, rbac_role, department_id,
      seat_x, seat_y, seat_z, seat_rot_y, appearance_json,
      base_salary, allowance, kpi_score, current_task, activity_state, status, work_history_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, 'Work', 'ACTIVE', ?)
  `);
  for (const e of EMPLOYEES_30) {
    const appearance = {
      skinTone: '#F1C2A0',
      hairColor: e.gender === 'Nam' ? '#1E293B' : '#271C19',
      hairStyle: e.hairStyle,
      outfitTop: e.outfitTop,
      outfitBottom: e.outfitBottom,
      tieOrAccent: e.tie,
      glasses: e.glasses ?? false,
    };
    const history = mode === 'SIMULATION'
      ? [`[08:30] Check-in ca làm việc tại ${e.departmentId}`, `[09:15] ${e.currentTask}`]
      : [`Khởi tạo hồ sơ nhân sự ${e.code}`];
    insertEmp.run(
      e.code,
      e.fullName,
      e.gender,
      e.roleTitle,
      e.rbacRole,
      e.departmentId,
      e.seatX,
      e.seatZ,
      e.seatRotY,
      JSON.stringify(appearance),
      e.baseSalary,
      e.allowance,
      e.kpiScore,
      mode === 'SIMULATION' ? e.currentTask : 'Sẵn sàng tiếp nhận nhiệm vụ thực tế',
      JSON.stringify(history),
    );
  }

  // 4. Seed Suppliers
  const insertSup = db.prepare(`
    INSERT INTO suppliers (code, name, contact_name, phone, email, address, rating)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const supplierIds: number[] = [];
  for (const s of SUPPLIERS) {
    const res = insertSup.run(s.code, s.name, s.contactName, s.phone, s.email, s.address, s.rating);
    supplierIds.push(Number(res.lastInsertRowid));
  }

  // 5. Seed 52+ Components
  const insertComp = db.prepare(`
    INSERT INTO components (
      sku, name, category, brand, model, image_url, specs_json,
      cost_price, sell_price, stock_qty, reserved_qty, min_stock, warranty_months,
      supplier_id, price_note, recommended_segments_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)
  `);
  const componentMap = new Map<string, { id: number; sku: string; name: string; category: ComponentCategory; sellPrice: number; costPrice: number }>();
  const priceNote = mode === 'SIMULATION'
    ? 'Giá mô phỏng tham khảo (chưa xác minh thị trường)'
    : 'Giá nội bộ cấu hình trực tiếp';
  for (const c of COMPONENTS_52) {
    const qty = mode === 'SIMULATION' ? c.stockQty : Math.max(0, Math.floor(c.stockQty / 2));
    const res = insertComp.run(
      c.sku,
      c.name,
      c.category,
      c.brand,
      c.model,
      `/assets/parts/${c.category.toLowerCase()}.svg`,
      JSON.stringify(c.specs),
      c.costPrice,
      c.sellPrice,
      qty,
      c.minStock,
      c.warrantyMonths,
      supplierIds[c.supplierIndex] ?? supplierIds[0],
      priceNote,
      JSON.stringify(c.segments),
    );
    componentMap.set(c.sku, {
      id: Number(res.lastInsertRowid),
      sku: c.sku,
      name: c.name,
      category: c.category,
      sellPrice: c.sellPrice,
      costPrice: c.costPrice,
    });
  }

  // 6. Seed Scenario Templates
  const insertTpl = db.prepare(`
    INSERT INTO scenario_templates (
      code, name, description, category, segment, default_budget, target_department, suggested_stage, preset_skus_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const t of SCENARIO_TEMPLATES) {
    insertTpl.run(
      t.code,
      t.name,
      t.description,
      t.category,
      t.segment,
      t.defaultBudget,
      t.targetDepartment,
      t.suggestedStage,
      JSON.stringify(t.presetSkus),
    );
  }

  // 7. Seed Zalo Settings & Report Schedules (both modes)
  db.prepare(`
    INSERT INTO zalo_settings (
      id, oa_id, app_id, webhook_secret, api_base_url, token_status, allowed_recipients_json, auto_schedule_enabled, updated_at
    ) VALUES (1, '', '', '', 'https://openapi.zalo.me/v3.0', 'NOT_CONFIGURED', ?, 1, ?)
  `).run(
    JSON.stringify([
      { recipientId: 'ZALO-DIR-001', name: 'Lưu Hoàng Thái (Giám đốc)', role: 'DIRECTOR', enabled: true },
      { recipientId: 'ZALO-VD-002', name: 'Tạ Quang Sơn (Phó giám đốc)', role: 'VICE_DIRECTOR', enabled: true },
      { recipientId: 'ZALO-ACC-017', name: 'Võ Thị Kim Chi (Kế toán trưởng)', role: 'ACCOUNTING', enabled: true },
    ]),
    nowIso,
  );

  const insertSchedule = db.prepare(`
    INSERT INTO report_schedules (code, name, cron_expr, timezone, report_type, is_enabled)
    VALUES (?, ?, ?, 'Asia/Ho_Chi_Minh', ?, 1)
  `);
  const schedules = [
    { code: 'MORNING_0800', name: '08:00 Morning Executive Brief', cron: '0 8 * * *', type: 'MORNING' },
    { code: 'MIDDAY_1200', name: '12:00 Midday Progress Report', cron: '0 12 * * *', type: 'MIDDAY' },
    { code: 'DAILY_1700', name: '17:00 Daily Executive Brief', cron: '0 17 * * *', type: 'DAILY' },
    { code: 'WEEKLY_SUN', name: 'Cuối tuần: Weekly Executive Brief', cron: '0 18 * * 0', type: 'WEEKLY' },
    { code: 'MONTHLY_END', name: 'Cuối tháng: Monthly Business Report', cron: '0 18 28-31 * *', type: 'MONTHLY' },
    { code: 'P0_REALTIME', name: 'P0 Critical Alert (Khi phát sinh)', cron: 'EVENT_DRIVEN', type: 'P0_ALERT' },
  ];
  for (const sc of schedules) {
    insertSchedule.run(sc.code, sc.name, sc.cron, sc.type);
  }

  // 8. Seed Attendance baseline for current month (sample data only)
  const currentMonth = new Date().toISOString().slice(0, 7);
  const allEmps = db.prepare('SELECT id, code, full_name, department_id, role_title, base_salary, allowance, kpi_score FROM employees').all() as Array<{
    id: number; code: string; full_name: string; department_id: DepartmentId; role_title: string; base_salary: number; allowance: number; kpi_score: number;
  }>;
  const insertAtt = db.prepare(`
    INSERT INTO attendance_records (employee_id, month, work_days, standard_days, leave_days, absent_days, overtime_hours, shift_type)
    VALUES (?, ?, ?, 26, ?, ?, ?, 'HC')
  `);
  if (mode === 'SIMULATION') for (let i = 0; i < allEmps.length; i++) {
    const emp = allEmps[i];
    const workDays = i % 7 === 0 ? 25 : 26;
    const leaveDays = mode === 'SIMULATION' && i % 7 === 0 ? 1 : 0;
    const ot = mode === 'SIMULATION' ? (i % 4) * 3 : 0;
    insertAtt.run(emp.id, currentMonth, workDays, leaveDays, 0, ot);
  }

  // Stop here for LIVE mode (keep LIVE clean of simulated customers/cases/orders/metrics!)
  if (mode === 'LIVE') {
    db.prepare(`
      INSERT INTO activity_logs (source, actor_code, department_id, case_code, message, level, created_at)
      VALUES ('SYSTEM', 'SYSTEM', 'ROOM_DIRECTOR', NULL, 'Khởi tạo môi trường LIVE sạch — sẵn sàng tiếp nhận dữ liệu thực tế.', 'INFO', ?)
    `).run(nowIso);
    return;
  }

  // 9. SIMULATION-ONLY SEED DATA: Customers, Cases, Quotations, Orders, Payroll, Daily Metrics, Logs
  const insertCust = db.prepare(`
    INSERT INTO customers (code, full_name, phone, email, segment, requirement, budget, tier, appearance_json, status, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const customerIds: number[] = [];
  for (const cu of CUSTOMERS_8) {
    const res = insertCust.run(
      cu.code,
      cu.fullName,
      cu.phone,
      cu.email,
      cu.segment,
      cu.requirement,
      cu.budget,
      cu.tier,
      JSON.stringify({ skinTone: '#F1C2A0', hairColor: '#1E293B', hairStyle: 'short', outfitTop: cu.outfitTop, outfitBottom: cu.outfitBottom }),
      cu.status,
      cu.notes,
    );
    customerIds.push(Number(res.lastInsertRowid));
  }

  const buildItems = (skus: string[]): CaseConfigItem[] =>
    skus
      .map((s) => componentMap.get(s))
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .map((c) => ({
        componentId: c.id,
        sku: c.sku,
        name: c.name,
        category: c.category,
        qty: 1,
        unitPrice: c.sellPrice,
        costPrice: c.costPrice,
      }));

  const insertCase = db.prepare(`
    INSERT INTO cases (
      code, title, customer_id, customer_budget, segment, requirement, stage,
      department_id, assigned_employee_code, priority, deadline, config_items_json,
      compatibility_status, compatibility_summary, qa_passed, is_overdue, scenario_code, handover_history_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const today = new Date();
  const plusHours = (h: number) => new Date(today.getTime() + h * 3600000).toISOString();
  const seededCases = [
    {
      code: 'PC-001',
      title: 'PC Gaming 4K & Dựng video Premiere',
      customerIdx: 0,
      budget: 48000000,
      segment: 'VIDEO_EDITING',
      req: 'PC Gaming 4K & Dựng video Premiere / DaVinci',
      stage: 'SALES_CONSULTING',
      dept: 'ROOM_SALES',
      emp: 'NV-007',
      prio: 'P1',
      deadline: plusHours(24),
      skus: SCENARIO_TEMPLATES[0].presetSkus,
      compat: 'PASS',
      compatMsg: 'Đạt 13/13 tiêu chí tương thích & sẵn kho',
      qa: 0,
      overdue: 0,
      scen: 'PC-001',
    },
    {
      code: 'PC-002',
      title: 'Workstation Đồ họa & Blender Render',
      customerIdx: 1,
      budget: 60000000,
      segment: 'GRAPHICS_BLENDER',
      req: 'Workstation Render Blender & Lumion',
      stage: 'TECH_COMPAT_CHECK',
      dept: 'ROOM_TECH',
      emp: 'NV-020',
      prio: 'P0',
      deadline: plusHours(-2),
      skus: SCENARIO_TEMPLATES[1].presetSkus,
      compat: 'PASS',
      compatMsg: 'Đạt 13/13 tiêu chí tương thích (Cần kiểm tra BIOS Ryzen 9000)',
      qa: 0,
      overdue: 1,
      scen: 'PC-002',
    },
    {
      code: 'PC-003',
      title: 'Combo PC Streamer RGB Studio',
      customerIdx: 2,
      budget: 42000000,
      segment: 'STREAMER',
      req: 'PC Stream Game + Mic & Webcam trọn bộ',
      stage: 'PENDING_APPROVAL',
      dept: 'ROOM_DIRECTOR',
      emp: 'NV-001',
      prio: 'P1',
      deadline: plusHours(16),
      skus: SCENARIO_TEMPLATES[2].presetSkus,
      compat: 'PASS',
      compatMsg: 'Tương thích hoàn toàn, chờ Giám đốc phê duyệt báo giá',
      qa: 0,
      overdue: 0,
      scen: 'PC-003',
    },
    {
      code: 'PC-004',
      title: 'Nâng cấp RTX 5060 Ti & PSU ATX 3.1',
      customerIdx: 3,
      budget: 19000000,
      segment: 'UPGRADE',
      req: 'Nâng cấp GPU RTX 5060 Ti + Nguồn ATX 3.1',
      stage: 'ASSEMBLY_IN_PROGRESS',
      dept: 'ROOM_ASSEMBLY',
      emp: 'NV-026',
      prio: 'P2',
      deadline: plusHours(8),
      skus: SCENARIO_TEMPLATES[3].presetSkus,
      compat: 'PASS',
      compatMsg: 'Nguồn 750W ATX 3.1 đáp ứng đầu 12V-2x6 của RTX 5060 Ti',
      qa: 0,
      overdue: 0,
      scen: 'PC-004',
    },
    {
      code: 'PC-005',
      title: 'AI Workstation PyTorch 64GB RAM',
      customerIdx: 4,
      budget: 75000000,
      segment: 'AI_WORKSTATION',
      req: 'Máy trạm AI Local LLM / PyTorch 64GB RAM',
      stage: 'PAYMENT_COMPLETED',
      dept: 'ROOM_ACCOUNTING',
      emp: 'NV-017',
      prio: 'P1',
      deadline: plusHours(48),
      skus: ['CPU-U7-265K', 'GPU-RTX4080S-16G', 'MB-Z890-ATX-D5', 'RAM-D5-64G-6000', 'SSD-NVME-2TB-G5', 'PSU-1000W-PLT', 'CASE-EATX-PRO', 'COOL-AIO-360'],
      compat: 'PASS',
      compatMsg: 'Đạt 13/13 tiêu chí Workstation',
      qa: 1,
      overdue: 0,
      scen: null,
    },
    {
      code: 'PC-006',
      title: 'PC Văn phòng Kế toán + Màn 24"',
      customerIdx: 5,
      budget: 16000000,
      segment: 'OFFICE',
      req: 'Bộ PC văn phòng kế toán + màn hình 24"',
      stage: 'HANDOVER_COMPLETED',
      dept: 'ROOM_CSKH',
      emp: 'NV-012',
      prio: 'P3',
      deadline: plusHours(12),
      skus: ['CPU-R5-5600', 'MB-B550M-D4', 'RAM-D4-16G-3200', 'SSD-SATA-1TB', 'PSU-650W-BRZ', 'CASE-MATX-COMP', 'COOL-AIR-SINGLE', 'MON-24-FHD-100'],
      compat: 'PASS',
      compatMsg: 'Đạt chuẩn, đã bàn giao cho khách hàng',
      qa: 1,
      overdue: 0,
      scen: null,
    },
    {
      code: 'PC-007',
      title: 'Bảo hành định kỳ PC Gaming 2K',
      customerIdx: 6,
      budget: 35000000,
      segment: 'GAMING',
      req: 'Kiểm tra nhiệt độ & vệ sinh tản nhiệt định kỳ',
      stage: 'WARRANTY_RMA',
      dept: 'ROOM_WARRANTY',
      emp: 'NV-029',
      prio: 'P2',
      deadline: plusHours(30),
      skus: ['CPU-R7-7800X3D', 'GPU-RTX4070S-12G', 'MB-B650M-D5', 'RAM-D5-32G-6000', 'PSU-750W-ATX31', 'CASE-ATX-FLOW', 'COOL-AIO-240'],
      compat: 'PASS',
      compatMsg: 'Hồ sơ bảo hành chính hãng 36 tháng',
      qa: 1,
      overdue: 0,
      scen: 'WARRANTY_RMA',
    },
  ];

  const caseIdByCode = new Map<string, number>();
  for (const sc of seededCases) {
    const items = buildItems(sc.skus);
    const history = [
      {
        timestamp: nowIso,
        fromStage: 'INIT',
        toStage: sc.stage,
        departmentId: sc.dept,
        actorCode: sc.emp,
        note: `Khởi tạo hồ sơ ${sc.code} tại ${sc.dept}`,
      },
    ];
    const res = insertCase.run(
      sc.code,
      sc.title,
      customerIds[sc.customerIdx],
      sc.budget,
      sc.segment,
      sc.req,
      sc.stage,
      sc.dept,
      sc.emp,
      sc.prio,
      sc.deadline,
      JSON.stringify(items),
      sc.compat,
      sc.compatMsg,
      sc.qa,
      sc.overdue,
      sc.scen,
      JSON.stringify(history),
      nowIso,
      nowIso,
    );
    caseIdByCode.set(sc.code, Number(res.lastInsertRowid));
  }

  // Seed Quotations & Orders for PC-003 (Pending Approval), PC-004, PC-005, PC-006
  const insertQuote = db.prepare(`
    INSERT INTO quotations (
      code, version, case_id, customer_id, customer_budget, items_snapshot_json,
      subtotal, discount_amount, service_fee, tax_rate, tax_amount, total_amount, estimated_profit,
      within_budget, status, created_by, approved_by, issued_at, created_at, note
    ) VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, 0.08, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const createSeedQuote = (
    qCode: string,
    caseCode: string,
    customerIdx: number,
    budget: number,
    skus: string[],
    status: string,
    approvedBy: string | null,
  ): { quoteId: number; total: number } => {
    const items = buildItems(skus).map((i) => ({
      componentId: i.componentId,
      sku: i.sku,
      name: i.name,
      category: i.category,
      qty: i.qty,
      snapshotUnitPrice: i.unitPrice,
      snapshotCostPrice: i.costPrice,
    }));
    const subtotal = items.reduce((s, i) => s + i.snapshotUnitPrice * i.qty, 0);
    const totalCost = items.reduce((s, i) => s + i.snapshotCostPrice * i.qty, 0);
    const serviceFee = 350000;
    const discount = 500000;
    const taxable = Math.max(0, subtotal - discount + serviceFee);
    const taxAmount = Math.round(taxable * 0.08);
    const totalAmount = taxable + taxAmount;
    const estimatedProfit = subtotal - discount + serviceFee - totalCost;
    const res = insertQuote.run(
      qCode,
      caseIdByCode.get(caseCode)!,
      customerIds[customerIdx],
      budget,
      JSON.stringify(items),
      subtotal,
      discount,
      serviceFee,
      taxAmount,
      totalAmount,
      estimatedProfit,
      totalAmount <= budget ? 1 : 0,
      status,
      'NV-015',
      approvedBy,
      status === 'PENDING_APPROVAL' ? null : nowIso,
      nowIso,
      `Báo giá chuẩn cho hồ sơ ${caseCode}`,
    );
    return { quoteId: Number(res.lastInsertRowid), total: totalAmount };
  };

  createSeedQuote('BG-2026-001', 'PC-003', 2, 42000000, SCENARIO_TEMPLATES[2].presetSkus, 'PENDING_APPROVAL', null);
  const q4 = createSeedQuote('BG-2026-002', 'PC-004', 3, 19000000, SCENARIO_TEMPLATES[3].presetSkus, 'CONVERTED', 'NV-001');
  const q5 = createSeedQuote('BG-2026-003', 'PC-005', 4, 75000000, seededCases[4].skus, 'CONVERTED', 'NV-001');
  const q6 = createSeedQuote('BG-2026-004', 'PC-006', 5, 16000000, seededCases[5].skus, 'CONVERTED', 'NV-002');

  const insertOrder = db.prepare(`
    INSERT INTO orders (code, quotation_id, case_id, customer_id, total_amount, paid_amount, payment_status, fulfillment_status, warranty_until, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertOrder.run('DH-2026-001', q4.quoteId, caseIdByCode.get('PC-004')!, customerIds[3], q4.total, Math.round(q4.total * 0.5), 'PARTIAL', 'ASSEMBLING', null, nowIso);
  insertOrder.run('DH-2026-002', q5.quoteId, caseIdByCode.get('PC-005')!, customerIds[4], q5.total, q5.total, 'PAID', 'READY_HANDOVER', plusHours(24 * 365 * 3), nowIso);
  insertOrder.run('DH-2026-003', q6.quoteId, caseIdByCode.get('PC-006')!, customerIds[5], q6.total, q6.total, 'PAID', 'COMPLETED', plusHours(24 * 365 * 3), nowIso);

  // Seed Payroll for current month in SIMULATION
  const insertPayroll = db.prepare(`
    INSERT INTO payroll_records (
      month, employee_id, employee_code, employee_name, department_id, role_title,
      base_salary, work_days, standard_days, prorated_salary, allowance, kpi_bonus,
      commission, overtime_pay, deductions, net_salary, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT')
  `);
  const attRows = db.prepare('SELECT * FROM attendance_records WHERE month = ?').all(currentMonth) as Array<{
    id: number; employee_id: number; month: string; work_days: number; standard_days: number; leave_days: number; absent_days: number; overtime_hours: number; shift_type: 'HC';
  }>;
  for (const emp of allEmps) {
    const att = attRows.find((a) => a.employee_id === emp.id)!;
    const calc = calculateEmployeePayroll({
      employee: {
        id: emp.id,
        code: emp.code,
        fullName: emp.full_name,
        gender: 'Nam',
        roleTitle: emp.role_title,
        rbacRole: 'SALES',
        departmentId: emp.department_id,
        seatX: 0,
        seatY: 0,
        seatZ: 0,
        seatRotY: 0,
        appearance: { skinTone: '#F1C2A0', hairColor: '#1E293B', hairStyle: 'short', outfitTop: '#1E293B', outfitBottom: '#0F172A' },
        baseSalary: emp.base_salary,
        allowance: emp.allowance,
        kpiScore: emp.kpi_score,
        currentTask: '',
        activityState: 'Work',
        status: 'ACTIVE',
        workHistory: [],
      },
      attendance: {
        id: att.id,
        employeeId: emp.id,
        employeeCode: emp.code,
        month: currentMonth,
        workDays: att.work_days,
        standardDays: att.standard_days,
        leaveDays: att.leave_days,
        absentDays: att.absent_days,
        overtimeHours: att.overtime_hours,
        shiftType: att.shift_type,
      },
      salesRevenueContributed: emp.department_id === 'ROOM_SALES' ? 85000000 : emp.department_id === 'ROOM_SHOWROOM' ? 45000000 : 0,
    });
    insertPayroll.run(
      calc.month,
      calc.employeeId,
      calc.employeeCode,
      calc.employeeName,
      calc.departmentId,
      calc.roleTitle,
      calc.baseSalary,
      calc.workDays,
      calc.standardDays,
      calc.proratedSalary,
      calc.allowance,
      calc.kpiBonus,
      calc.commission,
      calc.overtimePay,
      calc.deductions,
      calc.netSalary,
    );
  }

  // Seed 7-day Revenue Metrics (matching visual scale of Reference Image 2, clearly Simulation DB)
  const insertDaily = db.prepare(`
    INSERT INTO daily_metrics (date_label, sort_order, revenue, cost, profit, orders_count, customers_count)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const sevenDays = [
    { label: '11/12', rev: 150000000, cost: 121000000, ord: 4, cust: 7 },
    { label: '12/12', rev: 165000000, cost: 133000000, ord: 5, cust: 8 },
    { label: '13/12', rev: 170000000, cost: 137000000, ord: 5, cust: 9 },
    { label: '14/12', rev: 160000000, cost: 129000000, ord: 4, cust: 8 },
    { label: '15/12', rev: 185000000, cost: 148000000, ord: 6, cust: 11 },
    { label: '16/12', rev: 210000000, cost: 168000000, ord: 7, cust: 12 },
    { label: '17/12', rev: 215000000, cost: 171000000, ord: 7, cust: 13 },
  ];
  sevenDays.forEach((d, idx) => {
    insertDaily.run(d.label, idx + 1, d.rev, d.cost, d.rev - d.cost, d.ord, d.cust);
  });

  // Seed initial activity logs
  const insertLog = db.prepare(`
    INSERT INTO activity_logs (source, actor_code, department_id, case_code, message, level, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertLog.run('SIMULATION', 'NV-003', 'ROOM_RECEPTION', 'PC-001', 'Lễ tân đón khách Nguyễn Minh Khang và chuyển sang Phòng Kinh doanh.', 'INFO', nowIso);
  insertLog.run('SIMULATION', 'NV-020', 'ROOM_TECH', 'PC-002', 'Kỹ thuật đang kiểm tra 13 tiêu chí tương thích cho Workstation Blender (P0 quá hạn).', 'WARN', nowIso);
  insertLog.run('SIMULATION', 'NV-015', 'ROOM_QUOTATION', 'PC-003', 'Đã phát hành báo giá BG-2026-001 chờ Giám đốc Lưu Hoàng Thái phê duyệt.', 'INFO', nowIso);
  insertLog.run('SIMULATION', 'NV-026', 'ROOM_ASSEMBLY', 'PC-004', 'Tổ lắp ráp đang hoàn thiện nâng cấp RTX 5060 Ti và nguồn ATX 3.1.', 'INFO', nowIso);
}
