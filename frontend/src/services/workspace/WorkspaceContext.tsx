import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { apiClient } from '../api/apiClient';
import type { Workspace, WorkspaceMember } from '../../shared/types/workspace';

interface WorkspaceContextType {
  currentWorkspace: Workspace | null;
  currentMembership: WorkspaceMember | null;
  workspaces: Workspace[];
  isLoading: boolean;
  fetchWorkspaces: () => Promise<void>;
  switchWorkspace: (workspaceId: string) => Promise<void>;
  createWorkspace: (data: CreateWorkspaceData) => Promise<Workspace>;
  updateWorkspace: (id: string, data: Partial<Workspace>) => Promise<void>;
  deleteWorkspace: (id: string) => Promise<void>;
  inviteMember: (workspaceId: string, data: InviteMemberData) => Promise<void>;
  updateMember: (workspaceId: string, memberId: string, data: UpdateMemberData) => Promise<void>;
  removeMember: (workspaceId: string, memberId: string) => Promise<void>;
  resendInvitation: (workspaceId: string, invitationId: string) => Promise<void>;
  cancelInvitation: (workspaceId: string, invitationId: string) => Promise<void>;
}

interface CreateWorkspaceData {
  name: string;
  slug?: string;
  default_currency_id?: string;
  default_language?: string;
  timezone?: string;
}

interface InviteMemberData {
  email: string;
  role_id: string;
}

interface UpdateMemberData {
  role_id?: string;
  is_active?: boolean;
}

const WorkspaceContext = createContext<WorkspaceContextType | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const {
    currentWorkspace,
    currentMembership,
    workspaces,
    isLoading,
    setCurrentWorkspace,
    setCurrentWorkspaceId,
    setWorkspaces,
    addWorkspace,
    updateWorkspace: storeUpdateWorkspace,
    removeWorkspace,
    setLoading,
    clearCurrentWorkspace,
  } = useWorkspaceStore();

  const [initializing, setInitializing] = useState(true);

  // Initialize workspaces on mount
  useEffect(() => {
    const initWorkspaces = async () => {
      setLoading(true);
      try {
        const response = await apiClient.get('/workspaces');
        const workspacesData = response.data.data;
        setWorkspaces(workspacesData);

        // If there's a current workspace ID stored, try to restore it
        const storedWorkspaceId = useWorkspaceStore.getState().currentWorkspaceId;
        if (storedWorkspaceId) {
          const workspace = workspacesData.find((w: Workspace) => w.id === storedWorkspaceId);
          if (workspace) {
            // Fetch membership for this workspace
            await fetchMembership(workspace.id);
          }
        }
      } catch (error) {
        console.error('Failed to fetch workspaces:', error);
      } finally {
        setLoading(false);
        setInitializing(false);
      }
    };

    initWorkspaces();
  }, []);

  const fetchMembership = async (workspaceId: string) => {
    try {
      const response = await apiClient.get(`/workspaces/${workspaceId}/members/me`);
      setCurrentWorkspace(
        workspaces.find((w) => w.id === workspaceId) || null,
        response.data.data
      );
    } catch {
      clearCurrentWorkspace();
    }
  };

  const fetchWorkspaces = async () => {
    setLoading(true);
    try {
      const response = await apiClient.get('/workspaces');
      setWorkspaces(response.data.data);
    } finally {
      setLoading(false);
    }
  };

  const switchWorkspace = async (workspaceId: string) => {
    setLoading(true);
    try {
      const response = await apiClient.post(`/workspaces/${workspaceId}/switch`);
      if (response.data.data) {
        await fetchMembership(workspaceId);
      }
    } finally {
      setLoading(false);
    }
  };

  const createWorkspace = async (data: CreateWorkspaceData) => {
    const response = await apiClient.post('/workspaces', data);
    const workspace = response.data.data;
    addWorkspace(workspace);
    return workspace;
  };

  const updateWorkspace = async (id: string, data: Partial<Workspace>) => {
    await apiClient.put(`/workspaces/${id}`, data);
    storeUpdateWorkspace(id, data);
  };

  const deleteWorkspace = async (id: string) => {
    await apiClient.delete(`/workspaces/${id}`);
    removeWorkspace(id);
  };

  const inviteMember = async (workspaceId: string, data: InviteMemberData) => {
    await apiClient.post(`/workspaces/${workspaceId}/members`, data);
  };

  const updateMember = async (workspaceId: string, memberId: string, data: UpdateMemberData) => {
    await apiClient.put(`/workspaces/${workspaceId}/members/${memberId}`, data);
  };

  const removeMember = async (workspaceId: string, memberId: string) => {
    await apiClient.delete(`/workspaces/${workspaceId}/members/${memberId}`);
  };

  const resendInvitation = async (workspaceId: string, invitationId: string) => {
    await apiClient.post(`/workspaces/${workspaceId}/invitations/${invitationId}/resend`);
  };

  const cancelInvitation = async (workspaceId: string, invitationId: string) => {
    await apiClient.delete(`/workspaces/${workspaceId}/invitations/${invitationId}`);
  };

  const value: WorkspaceContextType = {
    currentWorkspace,
    currentMembership,
    workspaces,
    isLoading: isLoading || initializing,
    fetchWorkspaces,
    switchWorkspace,
    createWorkspace,
    updateWorkspace,
    deleteWorkspace,
    inviteMember,
    updateMember,
    removeMember,
    resendInvitation,
    cancelInvitation,
  };

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error('useWorkspace must be used within a WorkspaceProvider');
  }
  return context;
}