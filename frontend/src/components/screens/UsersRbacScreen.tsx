/** @format */

import React, { useState, useEffect, useCallback } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Edit2,
  RotateCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  XCircle,
} from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import type { UserRole } from "@/types";
import {
  usersApi,
  rolesApi,
  ApiError,
  type UserDto,
  type RoleDto,
  type BackendUserStatus,
} from "@/services/api";
import { canManageWorkspace } from "@/lib/permissions";

interface UsersRbacScreenProps {
  currentRole: UserRole;
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
}

type EmployeeTab = "all" | "pending" | "active" | "suspended";

interface EmployeeFormState {
  username: string;
  full_name: string;
  nickname: string;
  email: string;
  password: string;
  phone_number: string;
  role_id: string;
  status: "ACTIVE" | "INACTIVE" | "SUSPENDED";
}

const EMPTY_FORM: EmployeeFormState = {
  username: "",
  full_name: "",
  nickname: "",
  email: "",
  password: "",
  phone_number: "",
  role_id: "",
  status: "ACTIVE",
};

const normalizeStatus = (
  status?: BackendUserStatus,
): "ACTIVE" | "INACTIVE" | "SUSPENDED" => {
  const upper = String(status || "ACTIVE").toUpperCase();
  if (upper === "INACTIVE") return "INACTIVE";
  if (upper === "SUSPENDED") return "SUSPENDED";
  return "ACTIVE";
};

const isPendingUser = (u: UserDto) =>
  !u.is_verified || normalizeStatus(u.status) === "INACTIVE";

export const UsersRbacScreen: React.FC<UsersRbacScreenProps> = ({
  currentRole,
  searchQuery,
  onSearchQueryChange,
}) => {
  const canManage = canManageWorkspace(currentRole);

  const [users, setUsers] = useState<UserDto[]>([]);
  const [roles, setRoles] = useState<RoleDto[]>([]);
  const [activeTab, setActiveTab] = useState<EmployeeTab>("all");
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserDto | null>(null);
  const [form, setForm] = useState<EmployeeFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [approvingUser, setApprovingUser] = useState<UserDto | null>(null);
  const [approveRoleId, setApproveRoleId] = useState("");

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const [usersRes, rolesRes] = await Promise.all([
        usersApi.getUsers({ page: 1, limit: 100 }),
        rolesApi.getRoles(),
      ]);
      if (rolesRes.success && Array.isArray(rolesRes.data)) {
        setRoles(rolesRes.data);
      }
      if (usersRes.success && Array.isArray(usersRes.data)) {
        setUsers(usersRes.data);
      }
    } catch (err: any) {
      const apiErr =
        err instanceof ApiError ? err : new ApiError({ message: err?.message });
      setErrorMsg(apiErr.userMessage || "Gagal memuat data pegawai.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const pendingUsers = users.filter(isPendingUser);
  const activeUsers = users.filter(
    (u) => u.is_verified && normalizeStatus(u.status) === "ACTIVE",
  );
  const suspendedUsers = users.filter(
    (u) => normalizeStatus(u.status) === "SUSPENDED",
  );

  const visibleUsers = users.filter((u) => {
    const matchesTab =
      activeTab === "all"
        ? true
        : activeTab === "pending"
          ? isPendingUser(u)
          : activeTab === "active"
            ? u.is_verified && normalizeStatus(u.status) === "ACTIVE"
            : normalizeStatus(u.status) === "SUSPENDED";

    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      u.username.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.full_name || "").toLowerCase().includes(q) ||
      (u.nickname || "").toLowerCase().includes(q);

    return matchesTab && matchesSearch;
  });

  const defaultEmployeeRoleId = () =>
    roles.find((r) => r.code.toUpperCase() === "MEMBER")?.id ||
    roles[0]?.id ||
    "";

  const openCreateModal = () => {
    setEditingUser(null);
    setForm({
      ...EMPTY_FORM,
      role_id: defaultEmployeeRoleId(),
      status: "ACTIVE",
    });
    setFormError(null);
    setIsFormOpen(true);
  };

  const openEditModal = (user: UserDto) => {
    setEditingUser(user);
    setForm({
      username: user.username || "",
      full_name: user.full_name || "",
      nickname: user.nickname || "",
      email: user.email || "",
      password: "",
      phone_number: user.phone_number || "",
      role_id: user.role_id || defaultEmployeeRoleId(),
      status: normalizeStatus(user.status),
    });
    setFormError(null);
    setIsFormOpen(true);
  };

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.username.trim() || !form.email.trim()) {
      setFormError("Username dan email wajib diisi.");
      return;
    }

    if (!editingUser && form.password.trim().length < 6) {
      setFormError("Password awal minimal 6 karakter.");
      return;
    }

    if (editingUser && form.password.trim() && form.password.trim().length < 6) {
      setFormError("Password baru minimal 6 karakter.");
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingUser) {
        await usersApi.updateUser(editingUser.id, {
          username: form.username.trim(),
          full_name: form.full_name.trim() || undefined,
          nickname: form.nickname.trim() || undefined,
          email: form.email.trim(),
          phone_number: form.phone_number.trim() || undefined,
          role_id: form.role_id,
          status: form.status,
          password: form.password.trim() || undefined,
        });
        setNotice(`Data pegawai "${form.username.trim()}" berhasil diperbarui.`);
      } else {
        await usersApi.createUser({
          username: form.username.trim(),
          full_name: form.full_name.trim() || undefined,
          nickname: form.nickname.trim() || undefined,
          email: form.email.trim(),
          password: form.password.trim(),
          phone_number: form.phone_number.trim() || undefined,
          role_id: form.role_id,
          status: form.status,
          is_verified: form.status === "ACTIVE",
        });
        setNotice(`Akun pegawai "${form.username.trim()}" berhasil dibuat.`);
      }
      setIsFormOpen(false);
      await fetchData();
    } catch (err: any) {
      const apiErr =
        err instanceof ApiError ? err : new ApiError({ message: err?.message });
      setFormError(apiErr.userMessage || "Gagal menyimpan data pegawai.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const openApproveModal = (user: UserDto) => {
    setApprovingUser(user);
    setApproveRoleId(user.role_id || defaultEmployeeRoleId());
  };

  const handleConfirmApprove = async () => {
    if (!approvingUser) return;
    setErrorMsg(null);
    setNotice(null);
    setIsSubmitting(true);
    try {
      await usersApi.approveUser(approvingUser.id, {
        role_id: approveRoleId || undefined,
      });
      setNotice(`Akun "${approvingUser.username}" disetujui dan sudah aktif.`);
      setApprovingUser(null);
      await fetchData();
    } catch (err: any) {
      const apiErr =
        err instanceof ApiError ? err : new ApiError({ message: err?.message });
      setErrorMsg(apiErr.userMessage || "Gagal menyetujui akun pegawai.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (user: UserDto) => {
    if (!canManage || isPendingUser(user)) return;
    const nextStatus =
      normalizeStatus(user.status) === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    setErrorMsg(null);
    setNotice(null);
    try {
      await usersApi.updateUser(user.id, { status: nextStatus });
      setNotice(
        `Status akun "${user.username}" diubah ke ${nextStatus === "ACTIVE" ? "Aktif" : "Nonaktif"}.`,
      );
      await fetchData();
    } catch (err: any) {
      const apiErr =
        err instanceof ApiError ? err : new ApiError({ message: err?.message });
      setErrorMsg(apiErr.userMessage || "Gagal mengubah status akun.");
    }
  };

  const handleDeleteUser = async (user: UserDto, isReject = false) => {
    const promptText = isReject
      ? `Tolak dan hapus pendaftaran "${user.username}"?`
      : `Hapus akun pegawai "${user.username}" dari workspace?`;
    if (!window.confirm(promptText)) return;

    setErrorMsg(null);
    setNotice(null);
    try {
      await usersApi.deleteUser(user.id);
      setNotice(
        isReject
          ? `Pendaftaran "${user.username}" ditolak dan dihapus.`
          : `Akun pegawai "${user.username}" berhasil dihapus.`,
      );
      await fetchData();
    } catch (err: any) {
      const apiErr =
        err instanceof ApiError ? err : new ApiError({ message: err?.message });
      setErrorMsg(apiErr.userMessage || "Gagal menghapus akun pegawai.");
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-20">
      <div className="flex flex-col gap-2.5 rounded-lg border border-zinc-800 bg-zinc-950 p-3.5 text-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-zinc-300" />
          <span className="text-zinc-300">
            Otorisasi aktif:{" "}
            <strong className="text-zinc-100">{currentRole}</strong>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-zinc-400">
          <span>Aktif: {activeUsers.length}</span>
          <span
            className={pendingUsers.length > 0 ? "text-amber-300" : ""}
          >
            Menunggu Approval: {pendingUsers.length}
          </span>
          <span>Nonaktif: {suspendedUsers.length}</span>
        </div>
      </div>

      <Card>
        <CardHeader className="space-y-3 border-b border-zinc-800 pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-sm">
                Manajemen Pegawai &amp; Approval Akun
              </CardTitle>
              <CardDescription className="mt-1">
                Tambah akun pegawai langsung dari admin atau setujui pendaftaran mandiri sebelum digunakan sebagai penanggung jawab.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void fetchData()}
                disabled={isLoading}
                className="h-8 gap-1.5 px-2.5 text-xs"
              >
                <RotateCw
                  className={`h-3 w-3 ${isLoading ? "animate-spin" : ""}`}
                />
                Refresh
              </Button>
              {canManage && (
                <Button
                  type="button"
                  size="sm"
                  onClick={openCreateModal}
                  className="h-8 gap-1.5 bg-zinc-50 text-xs font-medium text-zinc-950 hover:bg-zinc-200"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Tambah Pegawai
                </Button>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex gap-1 overflow-x-auto rounded-md border border-zinc-800 bg-zinc-900 p-1 text-xs">
              {[
                { id: "all" as EmployeeTab, label: `Semua • ${users.length}` },
                {
                  id: "pending" as EmployeeTab,
                  label: `Menunggu Approval • ${pendingUsers.length}`,
                },
                {
                  id: "active" as EmployeeTab,
                  label: `Aktif • ${activeUsers.length}`,
                },
                {
                  id: "suspended" as EmployeeTab,
                  label: `Nonaktif • ${suspendedUsers.length}`,
                },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`shrink-0 rounded px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                    activeTab === tab.id
                      ? "bg-zinc-800 font-semibold text-zinc-100"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="w-full sm:w-72">
              <Input
                icon={<Search className="h-3.5 w-3.5" />}
                placeholder="Cari nama, username, atau email..."
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                className="h-8 text-xs"
              />
            </div>
          </div>

          {(errorMsg || notice) && (
            <div
              role={errorMsg ? "alert" : "status"}
              className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs ${
                errorMsg
                  ? "border-red-900 bg-red-950/40 text-red-200"
                  : "border-emerald-900 bg-emerald-950/30 text-emerald-200"
              }`}
            >
              {errorMsg ? (
                <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              )}
              <span>{errorMsg || notice}</span>
            </div>
          )}
        </CardHeader>

        <CardContent className="p-0">
          {isLoading && users.length === 0 ? (
            <p className="py-12 text-center text-xs text-zinc-500">
              Memuat data pegawai...
            </p>
          ) : visibleUsers.length === 0 ? (
            <p className="py-12 text-center text-xs text-zinc-500">
              Tidak ada pegawai pada filter ini.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Pegawai &amp; Email</TableHead>
                  <TableHead>Kontak</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status Akun</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleUsers.map((u) => {
                  const pending = isPendingUser(u);
                  const status = normalizeStatus(u.status);
                  return (
                    <TableRow key={u.id}>
                      <TableCell>
                        <div className="text-xs font-medium text-zinc-100">
                          {u.full_name || u.username}
                          {u.nickname && u.nickname !== u.full_name && (
                            <span className="ml-1.5 text-[10px] font-normal text-zinc-500">
                              • {u.nickname}
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[11px] text-zinc-500">
                          @{u.username} • {u.email}
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-[11px] text-zinc-400">
                        <div>{u.phone_number || "-"}</div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className="border-zinc-800 font-mono text-[10px] text-zinc-300"
                        >
                          {u.role?.name || u.role?.code || "-"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {pending ? (
                          <Badge
                            variant="outline"
                            className="border-amber-800 bg-amber-950/40 font-mono text-[10px] text-amber-300"
                          >
                            Menunggu Approval
                          </Badge>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleToggleStatus(u)}
                            disabled={!canManage}
                            className="cursor-pointer disabled:cursor-default"
                            title="Klik untuk aktifkan atau nonaktifkan akun"
                          >
                            <Badge
                              variant={
                                status === "ACTIVE" ? "success" : "destructive"
                              }
                              className="font-mono text-[10px]"
                            >
                              {status === "ACTIVE" ? (
                                <CheckCircle2 className="mr-1 h-2.5 w-2.5" />
                              ) : (
                                <XCircle className="mr-1 h-2.5 w-2.5" />
                              )}
                              {status === "ACTIVE" ? "Aktif" : "Nonaktif"}
                            </Badge>
                          </button>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {canManage && (
                          <div className="flex items-center justify-end gap-1.5">
                            {pending ? (
                              <>
                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={() => openApproveModal(u)}
                                  className="h-7 gap-1 bg-zinc-50 px-2.5 text-[11px] font-medium text-zinc-950 hover:bg-zinc-200"
                                >
                                  <UserCheck className="h-3 w-3" />
                                  Setujui
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => void handleDeleteUser(u, true)}
                                  className="h-7 border-red-900/70 px-2 text-[11px] text-red-300 hover:bg-red-950/40"
                                >
                                  Tolak
                                </Button>
                              </>
                            ) : (
                              <>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => openEditModal(u)}
                                  className="h-7 gap-1 border-zinc-700 px-2 text-[11px] text-zinc-200"
                                >
                                  <Edit2 className="h-3 w-3" />
                                  Edit
                                </Button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteUser(u, false)}
                                  className="rounded p-1.5 text-zinc-500 hover:bg-zinc-900 hover:text-red-400 cursor-pointer"
                                  title="Hapus akun pegawai"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Modal Tambah / Edit Pegawai */}
      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent onClose={() => setIsFormOpen(false)}>
          <form onSubmit={handleSaveEmployee}>
            <DialogHeader>
              <DialogTitle>
                {editingUser ? "Edit Data Pegawai" : "Tambah Akun Pegawai"}
              </DialogTitle>
              <DialogDescription>
                {editingUser
                  ? "Perbarui profil, email, role, atau status akun pegawai."
                  : "Buat akun pegawai baru yang langsung aktif dan dapat dipilih sebagai penanggung jawab."}
              </DialogDescription>
            </DialogHeader>

            <div className="my-3 space-y-3 text-xs">
              {formError && (
                <div className="flex items-center gap-2 rounded-md border border-red-800/50 bg-red-950/40 p-2.5 text-red-200">
                  <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="font-medium text-zinc-300">Username</label>
                  <Input
                    required
                    placeholder="Contoh: dimasp"
                    value={form.username}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, username: e.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-medium text-zinc-300">
                    Nama Panggilan
                  </label>
                  <Input
                    placeholder="Contoh: Dimas"
                    value={form.nickname}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, nickname: e.target.value }))
                    }
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-medium text-zinc-300">Nama Lengkap</label>
                <Input
                  placeholder="Contoh: Dimas Pratama"
                  value={form.full_name}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, full_name: e.target.value }))
                  }
                />
              </div>

              <div className="space-y-1">
                <label className="font-medium text-zinc-300">Email Kerja</label>
                <Input
                  required
                  type="email"
                  placeholder="nama@perusahaan.com"
                  value={form.email}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, email: e.target.value }))
                  }
                />
              </div>

              <div className="space-y-1">
                <label className="font-medium text-zinc-300">
                  {editingUser
                    ? "Password Baru — kosongkan jika tidak diubah"
                    : "Password Awal"}
                </label>
                <Input
                  type="password"
                  required={!editingUser}
                  placeholder="Minimal 6 karakter"
                  value={form.password}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, password: e.target.value }))
                  }
                />
              </div>

              <div className="space-y-1">
                <label className="font-medium text-zinc-300">
                  Nomor Telepon
                </label>
                <Input
                  placeholder="+62 812-xxxx-xxxx"
                  value={form.phone_number}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      phone_number: e.target.value,
                    }))
                  }
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="font-medium text-zinc-300">Role</label>
                  <select
                    value={form.role_id}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, role_id: e.target.value }))
                    }
                    className="h-9 w-full rounded-md border border-zinc-800 bg-zinc-950 px-2.5 text-xs text-zinc-200 focus:outline-none"
                  >
                    {roles.map((role) => (
                      <option key={role.id} value={role.id}>
                        {role.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="font-medium text-zinc-300">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        status: e.target.value as
                          | "ACTIVE"
                          | "INACTIVE"
                          | "SUSPENDED",
                      }))
                    }
                    className="h-9 w-full rounded-md border border-zinc-800 bg-zinc-950 px-2.5 text-xs text-zinc-200 focus:outline-none"
                  >
                    <option value="ACTIVE">Aktif</option>
                    <option value="INACTIVE">Menunggu Approval</option>
                    <option value="SUSPENDED">Nonaktif</option>
                  </select>
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsFormOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting}
                className="bg-zinc-50 font-medium text-zinc-950 hover:bg-zinc-200"
              >
                {isSubmitting
                  ? "Menyimpan..."
                  : editingUser
                    ? "Simpan Perubahan"
                    : "Buat Akun Pegawai"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Persetujuan Akun */}
      <Dialog
        open={Boolean(approvingUser)}
        onOpenChange={(open) => {
          if (!open) setApprovingUser(null);
        }}
      >
        <DialogContent onClose={() => setApprovingUser(null)}>
          <DialogHeader>
            <DialogTitle>Setujui Akun Pegawai</DialogTitle>
            <DialogDescription>
              Aktifkan akun hasil pendaftaran mandiri agar pengguna dapat masuk dan menjadi penanggung jawab tugas.
            </DialogDescription>
          </DialogHeader>

          <div className="my-3 space-y-3 text-xs">
            <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-3 text-zinc-300">
              <div className="font-semibold text-zinc-100">
                {approvingUser?.full_name || approvingUser?.username}
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-zinc-400">
                @{approvingUser?.username} • {approvingUser?.email}
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-medium text-zinc-300">
                Tetapkan Role Akun
              </label>
              <select
                value={approveRoleId}
                onChange={(e) => setApproveRoleId(e.target.value)}
                className="h-9 w-full rounded-md border border-zinc-800 bg-zinc-950 px-2.5 text-xs text-zinc-200 focus:outline-none"
              >
                {roles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setApprovingUser(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleConfirmApprove()}
              className="bg-zinc-50 font-medium text-zinc-950 hover:bg-zinc-200"
            >
              {isSubmitting ? "Memproses..." : "Setujui & Aktifkan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="flex items-center justify-between border-t border-zinc-850 pt-2 text-[10px] text-zinc-500">
        <span>MeetUs • Pengguna &amp; RBAC</span>
        <span className="font-mono">Admin Approval Enabled</span>
      </div>
    </div>
  );
};
