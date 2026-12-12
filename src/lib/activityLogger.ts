import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

export interface LogActivityPayload {
  actorUid: string;
  actorName: string;
  actorEmail: string;
  actorRole: string;
  actorDivision: string;
  action: string;
  module: string;
  targetId?: string;
  details: string;
}

export async function logActivity(payload: LogActivityPayload): Promise<void> {
  try {
    await addDoc(collection(db, 'activityLogs'), {
      actorUid: payload.actorUid.slice(0, 128),
      actorName: (payload.actorName || 'Staf LPK').slice(0, 100),
      actorEmail: (payload.actorEmail || 'unknown@lpk.local').slice(0, 120),
      actorRole: (payload.actorRole || 'Staf').slice(0, 60),
      actorDivision: (payload.actorDivision || 'Umum').slice(0, 60),
      action: payload.action.slice(0, 80),
      module: payload.module.slice(0, 40),
      targetId: (payload.targetId || '').slice(0, 128),
      details: payload.details.slice(0, 300),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'activityLogs');
  }
}
