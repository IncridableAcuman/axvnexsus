import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BranchDetailsModal } from '../BranchDetailsModal';
import { branchApi } from '@/api';
import type {
  BranchDto,
  BranchGroupDto,
  BranchMentorDto,
  BranchRoomDto,
  BranchActivityDto,
  BranchStatisticsDto,
} from '@/types';

vi.mock('@/api', () => ({
  branchApi: {
    getStatistics: vi.fn(),
    getGroups: vi.fn(),
    getRooms: vi.fn(),
    getMentors: vi.fn(),
    getActivity: vi.fn(),
    createRoom: vi.fn(),
    updateRoom: vi.fn(),
    deleteRoom: vi.fn(),
  },
}));

const ok = <T,>(data: T) => ({ data: { success: true, data } }) as any;

const branch: BranchDto = {
  id: 1,
  name: 'IT Park Yangiariq filiali',
  code: 'ITP-YANGIARIQ',
  description: 'Asosiy tayanch IT markazi',
  region: 'Xorazm viloyati',
  district: 'Yangiariq tumani',
  address: 'Mustaqillik ko‘chasi, 24-uy',
  phone: '+998 62 227 12 34',
  email: 'yangiariq@axm.uz',
  status: 'ACTIVE',
  studentCount: 29,
  groupCount: 2,
  mentorCount: 2,
  roomCount: 4,
  createdAt: '2026-09-01T08:00:00',
  updatedAt: '2026-11-13T10:00:00',
} as BranchDto;

const stats: BranchStatisticsDto = {
  branchId: 1,
  branchName: branch.name,
  branchCode: branch.code,
  totalStudents: 31,
  activeStudents: 27,
  totalGroups: 3,
  activeGroups: 2,
  totalMentors: 4,
  totalRooms: 2,
  totalRoomCapacity: 64,
  averageGroupSize: 14.5,
  capacityUtilizationRate: 45.3,
  hasCapacityData: true,
};

const groups: BranchGroupDto[] = [
  { id: 1, groupCode: 'G-8A', gradeLevel: '8-sinf', subject: 'Python', mentorName: 'Ali Valiyev', room: 'Lab 1', studentCount: 18, maxCapacity: 16, overCapacity: true, status: 'ACTIVE' },
  { id: 2, groupCode: 'G-11B', gradeLevel: '11-sinf', subject: 'Java', mentorName: 'Vali Aliyev', studentCount: 10, maxCapacity: 16, overCapacity: false, status: 'COMPLETED' },
];

const mentors: BranchMentorDto[] = [
  { id: 1, fullName: 'Ali Valiyev', role: 'MENTOR', phone: '+998901112233', email: 'ali@axm.uz', assignedGroupCount: 1, assignedGroups: ['G-8A'], weeklyWorkloadHours: 12, status: 'ACTIVE' },
  { id: 2, fullName: 'Sardor Karimov', role: 'ENGLISH_MENTOR', assignedGroupCount: 0, assignedGroups: [], weeklyWorkloadHours: 0, status: 'INACTIVE' },
];

const rooms: BranchRoomDto[] = [
  { id: 10, name: 'IT Lab 1', branchId: 1, branchName: branch.name, roomType: 'IT_LAB', capacity: 16, status: 'ACTIVE', currentOccupancy: 18, assignedGroups: ['G-8A'], availabilityStatus: 'OVERLOADED' },
];

const activities: BranchActivityDto[] = [
  { id: 1, action: 'BRANCH_UPDATED', entityName: 'Branch', entityId: '1', performedBy: 'admin', details: 'Telefon yangilandi', createdAt: '2026-11-13T10:00:00' },
];

let queryClient: QueryClient;

const mockData = (overrides: Partial<Record<string, unknown>> = {}) => {
  vi.mocked(branchApi.getStatistics).mockResolvedValue(ok(overrides.stats ?? stats));
  vi.mocked(branchApi.getGroups).mockResolvedValue(ok(overrides.groups ?? groups));
  vi.mocked(branchApi.getMentors).mockResolvedValue(ok(overrides.mentors ?? mentors));
  vi.mocked(branchApi.getRooms).mockResolvedValue(ok(overrides.rooms ?? rooms));
  vi.mocked(branchApi.getActivity).mockResolvedValue(ok(overrides.activities ?? activities));
};

const renderModal = (props: Partial<React.ComponentProps<typeof BranchDetailsModal>> = {}) => {
  const onClose = vi.fn();
  const onEdit = vi.fn();
  const ui = (p: Partial<React.ComponentProps<typeof BranchDetailsModal>>) => (
    <QueryClientProvider client={queryClient}>
      <BranchDetailsModal isOpen onClose={onClose} branch={branch} onEdit={onEdit} {...p} />
    </QueryClientProvider>
  );
  const utils = render(ui(props));
  return { ...utils, onClose, onEdit, rerenderWith: (p: typeof props) => utils.rerender(ui(p)) };
};

const openTab = async (name: RegExp) => {
  const tab = await screen.findByRole('tab', { name });
  fireEvent.mouseDown(tab, { button: 0 });
  fireEvent.click(tab);
  await waitFor(() => expect(tab).toHaveAttribute('data-state', 'active'));
};

describe('BranchDetailsModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    mockData();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders nothing without a branch', () => {
    const { container } = renderModal({ branch: null });
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(branchApi.getStatistics).not.toHaveBeenCalled();
  });

  it('renders nothing visible when closed', () => {
    renderModal({ isOpen: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows header, KPI statistics and contact info on the overview tab', async () => {
    renderModal();
    expect(screen.getByRole('heading', { name: branch.name })).toBeInTheDocument();
    expect(screen.getByText('Filial kodi: ITP-YANGIARIQ')).toBeInTheDocument();

    expect(await screen.findByText('31')).toBeInTheDocument();
    expect(screen.getByText('27')).toBeInTheDocument();
    expect(screen.getAllByText('45.3%').length).toBeGreaterThan(0);
    expect(screen.getByText('O‘rindiqlar: 64 ta')).toBeInTheDocument();

    expect(screen.getByText('Yangiariq tumani')).toBeInTheDocument();
    expect(screen.getByText('Mustaqillik ko‘chasi, 24-uy')).toBeInTheDocument();
    expect(screen.getByText('+998 62 227 12 34')).toBeInTheDocument();
    expect(screen.getByText('yangiariq@axm.uz')).toBeInTheDocument();
    expect(screen.getByText('Asosiy tayanch IT markazi')).toBeInTheDocument();
    expect(branchApi.getStatistics).toHaveBeenCalledWith(1);
  });

  it('shows N/A and hides optional rows when capacity data / fields are missing', async () => {
    mockData({ stats: { ...stats, hasCapacityData: false, totalRoomCapacity: 0, capacityUtilizationRate: null } });
    renderModal({
      branch: { ...branch, district: undefined, address: undefined, phone: undefined, email: undefined, description: undefined } as any,
    });
    expect(await screen.findByText('N/A')).toBeInTheDocument();
    expect(screen.getByText('Xonalar kiritilmagan')).toBeInTheDocument();
    expect(screen.getByText('Mavjud emas')).toBeInTheDocument();
    expect(screen.queryByText('yangiariq@axm.uz')).not.toBeInTheDocument();
    expect(screen.queryByText('Asosiy tayanch IT markazi')).not.toBeInTheDocument();
  });

  it('falls back to branch counters while statistics are unavailable', async () => {
    vi.mocked(branchApi.getStatistics).mockResolvedValue({ data: {} } as any);
    renderModal();
    await waitFor(() => expect(screen.getByText('29')).toBeInTheDocument());
  });

  it('edit button closes details and forwards the branch to onEdit', () => {
    const { onClose, onEdit } = renderModal();
    fireEvent.click(screen.getByRole('button', { name: /Filialni tahrirlash/i }));
    expect(onClose).toHaveBeenCalled();
    expect(onEdit).toHaveBeenCalledWith(branch);
  });

  it('hides the edit button when onEdit is not provided', () => {
    renderModal({ onEdit: undefined });
    expect(screen.queryByRole('button', { name: /Filialni tahrirlash/i })).not.toBeInTheDocument();
  });

  describe('groups tab', () => {
    it('lists groups with over-capacity warning and filters by search/grade/status', async () => {
      renderModal();
      await openTab(/Guruhlar \(2\)/);
      expect(screen.getByText('G-8A')).toBeInTheDocument();
      expect(screen.getByText('G-11B')).toBeInTheDocument();
      expect(screen.getByText('(Sig‘imdan oshgan!)')).toBeInTheDocument();

      const search = screen.getByRole('textbox', { name: /Guruh kodi yoki fan/ });
      fireEvent.change(search, { target: { value: 'java' } });
      expect(screen.queryByText('G-8A')).not.toBeInTheDocument();
      expect(screen.getByText('G-11B')).toBeInTheDocument();

      fireEvent.change(search, { target: { value: '' } });
      fireEvent.change(screen.getByRole('combobox', { name: 'Sinf' }), { target: { value: '8-sinf' } });
      expect(screen.getByText('G-8A')).toBeInTheDocument();
      expect(screen.queryByText('G-11B')).not.toBeInTheDocument();

      fireEvent.change(screen.getByRole('combobox', { name: 'Holat' }), { target: { value: 'COMPLETED' } });
      expect(screen.getByText(/hech qanday ta‘lim guruhi topilmadi/)).toBeInTheDocument();
    });
  });

  describe('mentors tab', () => {
    it('lists mentors with groups and workload, and handles missing contacts', async () => {
      renderModal();
      await openTab(/Mentorlar \(2\)/);
      expect(screen.getByText('Sardor Karimov')).toBeInTheDocument();
      expect(screen.getByText('ali@axm.uz')).toBeInTheDocument();
      expect(screen.getByText('12 soat/hafta')).toBeInTheDocument();
      expect(screen.getByText('0 soat/hafta')).toBeInTheDocument();
    });

    it('shows an empty state with no mentors', async () => {
      mockData({ mentors: [] });
      renderModal();
      await openTab(/Mentorlar \(0\)/);
      expect(screen.getByText(/biriktirilgan mentorlar mavjud emas/)).toBeInTheDocument();
    });
  });

  describe('activity tab', () => {
    it('lists audit entries', async () => {
      renderModal();
      await openTab(/Audit tarixi \(1\)/);
      expect(screen.getByText('BRANCH_UPDATED')).toBeInTheDocument();
      expect(screen.getByText('Telefon yangilandi')).toBeInTheDocument();
    });

    it('shows an empty state', async () => {
      mockData({ activities: [] });
      renderModal();
      await openTab(/Audit tarixi \(0\)/);
      expect(screen.getByText(/audit jurnali yozuvlari mavjud emas/)).toBeInTheDocument();
    });
  });

  describe('rooms tab', () => {
    it('lists rooms with occupancy and labelled action buttons', async () => {
      renderModal();
      await openTab(/Laboratoriyalar & Xonalar \(1\)/);
      expect(screen.getByText('IT Lab 1')).toBeInTheDocument();
      expect(screen.getByText('16 ta o‘rin')).toBeInTheDocument();
      expect(screen.getByText('18 o‘quvchi')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'IT Lab 1: Tahrirlash' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'IT Lab 1: O‘chirish' })).toBeInTheDocument();
    });

    it('validates and creates a room', async () => {
      vi.mocked(branchApi.createRoom).mockResolvedValueOnce(ok({ id: 11 }));
      renderModal();
      await openTab(/Laboratoriyalar & Xonalar/);
      fireEvent.click(screen.getByRole('button', { name: /Yangi laboratoriya \/ xona/ }));

      const dialog = await screen.findByRole('dialog', { name: /Yangi xona \/ laboratoriya qo‘shish/ });
      fireEvent.submit(within(dialog).getByLabelText(/nomi/).closest('form')!);
      expect(within(dialog).getByRole('alert')).toHaveTextContent('Xona nomi kiritilishi shart');

      fireEvent.change(within(dialog).getByLabelText(/nomi/), { target: { value: ' IT Lab 2 ' } });
      fireEvent.change(within(dialog).getByLabelText(/Sig‘im/), { target: { value: '0' } });
      fireEvent.submit(within(dialog).getByLabelText(/nomi/).closest('form')!);
      expect(within(dialog).getByRole('alert')).toHaveTextContent('Sig‘im kamida 1 o‘rin');

      fireEvent.change(within(dialog).getByLabelText(/Sig‘im/), { target: { value: '20' } });
      fireEvent.change(within(dialog).getByLabelText('Xona turi'), { target: { value: 'ROBOTICS_LAB' } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Saqlash' }));

      await waitFor(() =>
        expect(branchApi.createRoom).toHaveBeenCalledWith(1, {
          name: 'IT Lab 2',
          roomType: 'ROBOTICS_LAB',
          capacity: 20,
          status: 'ACTIVE',
        })
      );
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: /Yangi xona/ })).not.toBeInTheDocument()
      );
    });

    it('edits a room with prefilled values', async () => {
      vi.mocked(branchApi.updateRoom).mockResolvedValueOnce(ok(rooms[0]));
      renderModal();
      await openTab(/Laboratoriyalar & Xonalar/);
      fireEvent.click(screen.getByRole('button', { name: 'IT Lab 1: Tahrirlash' }));

      const dialog = await screen.findByRole('dialog', { name: 'Xonani tahrirlash' });
      expect(within(dialog).getByLabelText(/nomi/)).toHaveValue('IT Lab 1');
      expect(within(dialog).getByLabelText(/Sig‘im/)).toHaveValue(16);
      fireEvent.change(within(dialog).getByLabelText('Holati'), { target: { value: 'MAINTENANCE' } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Saqlash' }));

      await waitFor(() =>
        expect(branchApi.updateRoom).toHaveBeenCalledWith(1, 10, {
          name: 'IT Lab 1',
          roomType: 'IT_LAB',
          capacity: 16,
          status: 'MAINTENANCE',
        })
      );
    });

    it('keeps the room dialog open and shows the backend message on failure', async () => {
      vi.mocked(branchApi.createRoom).mockRejectedValueOnce({
        response: { data: { message: 'Bunday nomli xona mavjud' } },
      });
      renderModal();
      await openTab(/Laboratoriyalar & Xonalar/);
      fireEvent.click(screen.getByRole('button', { name: /Yangi laboratoriya \/ xona/ }));
      const dialog = await screen.findByRole('dialog', { name: /Yangi xona/ });
      fireEvent.change(within(dialog).getByLabelText(/nomi/), { target: { value: 'IT Lab 1' } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Saqlash' }));

      expect(await within(dialog).findByText('Bunday nomli xona mavjud')).toBeInTheDocument();
      expect(screen.getByRole('dialog', { name: /Yangi xona/ })).toBeInTheDocument();
    });

    it('deletes a room only after confirmation', async () => {
      vi.mocked(branchApi.deleteRoom).mockResolvedValueOnce({ data: { success: true } } as any);
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
      renderModal();
      await openTab(/Laboratoriyalar & Xonalar/);

      fireEvent.click(screen.getByRole('button', { name: 'IT Lab 1: O‘chirish' }));
      expect(confirmSpy).toHaveBeenCalledTimes(1);
      expect(branchApi.deleteRoom).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('button', { name: 'IT Lab 1: O‘chirish' }));
      await waitFor(() => expect(branchApi.deleteRoom).toHaveBeenCalledWith(1, 10));
    });

    it('surfaces delete failures to the user instead of swallowing them', async () => {
      vi.mocked(branchApi.deleteRoom).mockRejectedValueOnce({
        response: { data: { message: 'Xonaga guruhlar biriktirilgan' } },
      });
      vi.spyOn(window, 'confirm').mockReturnValue(true);
      renderModal();
      await openTab(/Laboratoriyalar & Xonalar/);
      fireEvent.click(screen.getByRole('button', { name: 'IT Lab 1: O‘chirish' }));
      expect(await screen.findByText('Xonaga guruhlar biriktirilgan')).toBeInTheDocument();
    });

    it('shows an empty state with no rooms', async () => {
      mockData({ rooms: [] });
      renderModal();
      await openTab(/Laboratoriyalar & Xonalar \(0\)/);
      expect(screen.getByText(/IT laboratoriya xonalari kiritilmagan/)).toBeInTheDocument();
    });
  });

  it('resets the active tab and filters when another branch is opened', async () => {
    const { rerenderWith } = renderModal();
    await openTab(/Guruhlar \(2\)/);
    fireEvent.change(screen.getByRole('textbox', { name: /Guruh kodi yoki fan/ }), {
      target: { value: 'java' },
    });

    rerenderWith({ branch: { ...branch, id: 2, name: 'Urganch IT Hub', code: 'URG-HUB' } as BranchDto });

    await waitFor(() =>
      expect(screen.getByRole('tab', { name: /Umumiy ko‘rinish/ })).toHaveAttribute('data-state', 'active')
    );
    expect(screen.getByText('Filial kodi: URG-HUB')).toBeInTheDocument();
    await openTab(/Guruhlar/);
    expect(screen.getByRole('textbox', { name: /Guruh kodi yoki fan/ })).toHaveValue('');
  });

  it('closes through the dialog close button', () => {
    const { onClose } = renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Yopish' }));
    expect(onClose).toHaveBeenCalled();
  });
});
