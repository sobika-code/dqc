import { localDb } from '@/src/shared/lib/localDb';
import { currentUser } from '@/src/features/auth/services/session';
import { Project, ProjectStatus } from '@/src/types';
import { activityService } from '@/src/features/activity/services/activityService';
import { notificationService } from '@/src/features/activity/services/notificationService';

const COLLECTION_NAME = 'projects';

export const projectService = {
  async testConnection() {
    return true;
  },

  async getProjects(filters?: { status?: ProjectStatus; createdByMe?: boolean }) {
    const userId = currentUser.uid;
    let projects = localDb.readCollection<Project>(COLLECTION_NAME);

    if (filters?.createdByMe) {
      projects = projects.filter(p => p.createdBy === userId);
    } else {
      projects = projects.filter(p => p.createdBy === userId || p.assigneeIds?.includes(userId));
    }

    if (filters?.status) {
      projects = projects.filter(p => p.status === filters.status);
    }

    return projects.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  async createProject(projectData: Partial<Project>) {
    const projects = localDb.readCollection<Project>(COLLECTION_NAME);

    const newProject: Project = {
      ...projectData,
      id: localDb.generateId('proj'),
      createdBy: currentUser.uid,
      createdAt: new Date().toISOString(),
      progress: 0,
      status: 'Pending',
      team: [],
      assigneeIds: projectData.assigneeIds || [currentUser.uid],
    } as Project;

    projects.push(newProject);
    localDb.writeCollection(COLLECTION_NAME, projects);

    await activityService.logActivity({
      action: 'Created',
      targetId: newProject.id,
      targetName: newProject.name,
      type: 'Project'
    });

    for (const assigneeId of newProject.assigneeIds) {
      if (assigneeId !== currentUser.uid) {
        await notificationService.notify(
          assigneeId,
          'New Project Assigned',
          `You have been assigned to ${newProject.name}`,
          'Created',
          newProject.id
        );
      }
    }

    return newProject;
  },

  async updateProject(id: string, updates: Partial<Project>) {
    const projects = localDb.readCollection<Project>(COLLECTION_NAME);
    const index = projects.findIndex(p => p.id === id);
    if (index === -1) throw new Error('Project not found');

    const oldData = projects[index];
    const updatedProject = { ...oldData, ...updates };
    projects[index] = updatedProject;
    localDb.writeCollection(COLLECTION_NAME, projects);

    await activityService.logActivity({
      action: 'Updated',
      targetId: id,
      targetName: updates.name || oldData.name,
      type: 'Project'
    });

    if (updates.status && updates.status !== oldData.status) {
      const creatorId = oldData.createdBy;
      if (creatorId !== currentUser.uid) {
        await notificationService.notify(
          creatorId,
          'Project Status Changed',
          `Project ${oldData.name} is now ${updates.status}`,
          updates.status as any,
          id
        );
      }

      for (const assigneeId of oldData.assigneeIds) {
        if (assigneeId !== currentUser.uid) {
          await notificationService.notify(
            assigneeId,
            'Project Status Updated',
            `${oldData.name} has been moved to ${updates.status}`,
            updates.status as any,
            id
          );
        }
      }
    }
  },

  async deleteProject(id: string) {
    const projects = localDb.readCollection<Project>(COLLECTION_NAME);
    const existing = projects.find(p => p.id === id);
    const name = existing?.name || 'Unknown';

    localDb.writeCollection(COLLECTION_NAME, projects.filter(p => p.id !== id));

    await activityService.logActivity({
      action: 'Deleted',
      targetId: id,
      targetName: name,
      type: 'Project'
    });
  }
};
