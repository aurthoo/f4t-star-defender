import { useState } from "react";
import { profileUrl } from "../utils/profile.ts";

const NAME_PARAMS: Record<string, string> = {
  color: "#ffffff",
  fontSize: "14px",
  fontWeight: "600",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  overflow: "hidden",
};

export function ParticipantProfile({
  participantId,
}: {
  participantId: string;
}) {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [nameFailed, setNameFailed] = useState(false);

  return (
    <>
      {avatarFailed ? (
        <span className="profile-avatar-fallback" aria-hidden="true">
          {participantId.slice(0, 1).toUpperCase()}
        </span>
      ) : (
        <iframe
          className="profile-avatar"
          src={profileUrl("avatar", participantId)}
          title={`Avatar for participant ${participantId}`}
          sandbox="allow-scripts allow-same-origin"
          onError={() => setAvatarFailed(true)}
        />
      )}
      {nameFailed ? (
        <span className="profile-name-fallback">{participantId}</span>
      ) : (
        <iframe
          className="profile-name"
          src={profileUrl("name", participantId, NAME_PARAMS)}
          title={`Name for participant ${participantId}`}
          sandbox="allow-scripts allow-same-origin"
          onError={() => setNameFailed(true)}
        />
      )}
    </>
  );
}