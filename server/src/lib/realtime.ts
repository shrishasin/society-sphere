import type { Server as SocketIOServer } from 'socket.io';
import { prisma } from './prisma.js';

let ioInstance: SocketIOServer | null = null;

export const setIO = (io: SocketIOServer) => {
  ioInstance = io;
};

export const getIO = () => ioInstance;

interface NotificationPayload {
  societyId: string;
  userIds: string[];
  title: string;
  body: string;
  eventType: string;
  metadata?: Record<string, unknown>;
}

export async function dispatchNotifications({
  societyId,
  userIds,
  title,
  body,
  eventType,
  metadata = {},
}: NotificationPayload) {
  const uniqueIds = Array.from(new Set(userIds)).filter(Boolean);
  if (uniqueIds.length === 0) return [];

  const created = await Promise.all(
    uniqueIds.map((userId) =>
      prisma.notification.create({
        data: {
          societyId,
          userId,
          title,
          body,
          eventType,
          metadataJson: JSON.stringify(metadata),
        },
      })
    )
  );

  if (ioInstance) {
    for (const notif of created) {
      ioInstance.to(`user:${notif.userId}`).emit('notification', notif);
    }
  }

  return created;
}

export async function notifyFlatResidents(
  societyId: string,
  flatId: string,
  title: string,
  body: string,
  eventType: string,
  metadata: Record<string, unknown> = {}
) {
  const residents = await prisma.user.findMany({
    where: { societyId, flatId, role: 'RESIDENT', active: true },
    select: { id: true },
  });
  return dispatchNotifications({
    societyId,
    userIds: residents.map((r) => r.id),
    title,
    body,
    eventType,
    metadata,
  });
}

export async function notifyRoleUsers(
  societyId: string,
  roles: string[],
  title: string,
  body: string,
  eventType: string,
  metadata: Record<string, unknown> = {}
) {
  const users = await prisma.user.findMany({
    where: { societyId, role: { in: roles }, active: true },
    select: { id: true },
  });
  return dispatchNotifications({
    societyId,
    userIds: users.map((u) => u.id),
    title,
    body,
    eventType,
    metadata,
  });
}

export function emitSocietyEvent(societyId: string, event: string, payload: unknown, roles?: string[]) {
  if (!ioInstance) return;
  if (roles && roles.length > 0) {
    for (const role of roles) {
      ioInstance.to(`role:${societyId}:${role}`).emit(event, payload);
    }
  } else {
    ioInstance.to(`society:${societyId}`).emit(event, payload);
  }
}

export function emitFlatEvent(flatId: string, event: string, payload: unknown) {
  if (!ioInstance) return;
  ioInstance.to(`flat:${flatId}`).emit(event, payload);
}
