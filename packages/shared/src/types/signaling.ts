import type { DeviceInfo, RoomSessionInfo, SelectedFileDescriptor } from "./transfer";

export type SignalingErrorCode =
  | "INVALID_PAYLOAD"
  | "ROOM_NOT_FOUND"
  | "ROOM_EXPIRED"
  | "ROOM_FULL"
  | "INVALID_PASSWORD"
  | "RATE_LIMITED"
  | "UNAUTHORIZED_PEER"
  | "INTERNAL_ERROR";

export interface SignalingAckError {
  ok: false;
  code: SignalingErrorCode;
  message: string;
}

export interface CreateRoomPayload {
  files: SelectedFileDescriptor[];
  device: DeviceInfo;
  password?: string;
}

export interface CreateRoomSuccess {
  ok: true;
  session: RoomSessionInfo;
}

export type CreateRoomAck = CreateRoomSuccess | SignalingAckError;

export interface JoinRoomPayload {
  shareCode: string;
  roomId?: string;
  password?: string;
  device: DeviceInfo;
}

export interface JoinRoomSuccess {
  ok: true;
  session: RoomSessionInfo;
  senderDevice: DeviceInfo;
  files: SelectedFileDescriptor[];
}

export type JoinRoomAck = JoinRoomSuccess | SignalingAckError;

export interface PeerJoinedEvent {
  roomId: string;
  peerDevice: DeviceInfo;
}

export interface PeerLeftEvent {
  roomId: string;
  role: "sender" | "receiver";
  reason: "left" | "disconnected" | "expired";
}

export interface TransferDecisionPayload {
  roomId: string;
}

export interface TransferDecisionEvent {
  roomId: string;
  accepted: boolean;
}

export interface SdpSignalPayload {
  roomId: string;
  sdp: {
    type: "offer" | "answer";
    sdp: string;
  };
}

export interface IceCandidateSignalPayload {
  roomId: string;
  candidate: {
    candidate: string;
    sdpMid?: string | null;
    sdpMLineIndex?: number | null;
    usernameFragment?: string | null;
  };
}

export interface IceConfigAck {
  ok: true;
  iceServers: RTCIceServer[];
  hasTurn: boolean;
}

export interface ClientToServerEvents {
  "ice:get-config": (callback: (ack: IceConfigAck) => void) => void;
  "room:create": (
    payload: CreateRoomPayload,
    callback: (ack: CreateRoomAck) => void
  ) => void;
  "room:join": (
    payload: JoinRoomPayload,
    callback: (ack: JoinRoomAck) => void
  ) => void;
  "room:leave": (payload: { roomId: string }) => void;
  "transfer:accept": (payload: TransferDecisionPayload) => void;
  "transfer:reject": (payload: TransferDecisionPayload) => void;
  "webrtc:offer": (payload: SdpSignalPayload) => void;
  "webrtc:answer": (payload: SdpSignalPayload) => void;
  "webrtc:ice-candidate": (payload: IceCandidateSignalPayload) => void;
}

export interface ServerToClientEvents {
  "peer:joined": (event: PeerJoinedEvent) => void;
  "peer:left": (event: PeerLeftEvent) => void;
  "transfer:decision": (event: TransferDecisionEvent) => void;
  "webrtc:offer": (payload: SdpSignalPayload) => void;
  "webrtc:answer": (payload: SdpSignalPayload) => void;
  "webrtc:ice-candidate": (payload: IceCandidateSignalPayload) => void;
}
