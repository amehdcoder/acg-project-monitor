import { useState, useEffect, useRef, useCallback } from "react";
import {
  PhoneOff,
  Mic,
  MicOff,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  Monitor,
  MonitorOff,
  Loader2,
  Phone,
  UserX,
  ShieldAlert,
  ImageIcon,
  Maximize,
  Minimize,
  Share2,
  Lock,
  Users,
  Crown,
  X,
  Hand,
  MessageSquare,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import type { ChatGroup, ChatGroupMember } from "@/hooks/useProjectChat";
import { useWebRTCCall, type Participant } from "@/hooks/useWebRTCCall";
import { computeVideoGridLayout } from "@/lib/calls/callLayout";
import { useVirtualBackground } from "@/hooks/useVirtualBackground";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { VirtualBackgroundPicker } from "./VirtualBackgroundPicker";
import { InCallChat } from "./InCallChat";

interface CallDialogProps {
  type: "voice" | "video";
  group: ChatGroup;
  members: ChatGroupMember[];
  isOpen: boolean;
  onClose: () => void;
}

export function CallDialog({
  type,
  group,
  members,
  isOpen,
  onClose,
}: CallDialogProps) {
  const roomId = `call-${group.id}`;
  const { user, isAdmin } = useAuth();
  const [showEndForAll, setShowEndForAll] = useState(false);
  const [isHost, setIsHost] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showParticipants, setShowParticipants] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false);
  const dialogContainerRef = useRef<HTMLDivElement>(null);
  const callStartTimeRef = useRef<Date>(new Date());
  const participantJoinTimesRef = useRef<Map<string, Date>>(new Map());

  const {
    localStream,
    participants,
    isMuted,
    isVideoOff,
    isSpeakerOff,
    isScreenSharing,
    screenShareAllowed,
    handRaisedUsers,
    isHandRaised,
    chatMessages,
    connectionState,
    error,
    mediaWarning,
    duration,
    userName,
    toggleMute,
    toggleVideo,
    toggleSpeaker,
    toggleScreenShare,
    replaceVideoTrack,
    setScreenSharePermission,
    toggleHandRaise,
    sendCallChatMessage,
  } = useWebRTCCall(roomId, type, isOpen);

  const [vbEnabled, setVbEnabled] = useState(false);

  const {
    outputStream: vbStream,
    isProcessing: vbProcessing,
    mode: vbMode,
    setBlurMode,
    loadBackgroundImage,
    disableBackground,
  } = useVirtualBackground({
    cameraStream: localStream,
    enabled: vbEnabled && type === "video",
  });

  // When virtual background stream changes, replace the video track sent to peers
  useEffect(() => {
    if (!vbStream) return;
    const vbVideoTrack = vbStream.getVideoTracks()[0];
    if (vbVideoTrack) {
      replaceVideoTrack(vbVideoTrack);
    }
  }, [vbStream, replaceVideoTrack]);

  const displayStream = vbStream || localStream;

  // Check if current user is the host (started the call) or admin
  useEffect(() => {
    if (!isOpen || !user) return;
    const checkHost = async () => {
      const { data } = await supabase
        .from("active_calls" as any)
        .select("started_by")
        .eq("chat_group_id", group.id)
        .eq("is_active", true)
        .maybeSingle();
      if (data) {
        setIsHost((data as any).started_by === user.id || isAdmin);
      }
    };
    checkHost();
  }, [isOpen, user, group.id, isAdmin]);

  // Listen for fullscreen change events (e.g. user presses Escape)
  useEffect(() => {
    const handler = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", handler);
    return () => document.removeEventListener("fullscreenchange", handler);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        const el = dialogContainerRef.current?.closest("[role='dialog']") as HTMLElement | null;
        if (el) {
          await el.requestFullscreen();
        }
      } else {
        await document.exitFullscreen();
      }
    } catch (err) {
      console.warn("Fullscreen toggle failed:", err);
    }
  }, []);

  // Track participant join times
  useEffect(() => {
    participants.forEach((p, id) => {
      if (!participantJoinTimesRef.current.has(id)) {
        participantJoinTimesRef.current.set(id, new Date());
      }
    });
  }, [participants]);

  const postAttendanceToChat = useCallback(async () => {
    if (!user) return;
    const endTime = new Date();
    const callDuration = formatDuration(duration);
    const startStr = callStartTimeRef.current.toLocaleString();
    const endStr = endTime.toLocaleString();

    // Build participant list with durations
    const participantEntries: { name: string; duration: string }[] = [];
    participantEntries.push({ name: `${userName} (Host)`, duration: callDuration });
    participants.forEach((p) => {
      const joinTime = participantJoinTimesRef.current.get(p.id) || callStartTimeRef.current;
      const presenceSecs = Math.floor((endTime.getTime() - joinTime.getTime()) / 1000);
      participantEntries.push({ name: p.name, duration: formatDuration(presenceSecs) });
    });

    const attendanceText = [
      `MEETING ATTENDANCE RECORD`,
      ``,
      `Subject: ${group.name} - ${type === "video" ? "Video" : "Voice"} Call`,
      `Date: ${callStartTimeRef.current.toLocaleDateString()}`,
      `Time: ${callStartTimeRef.current.toLocaleTimeString()} - ${endTime.toLocaleTimeString()}`,
      `Duration: ${callDuration}`,
      `Host: ${userName}`,
      ``,
      `Participants Present:`,
      ...participantEntries.map((p, i) => `${i + 1}. ${p.name} — Present for ${p.duration}`),
      ``,
      `Total Participants: ${participantEntries.length}`,
    ].join("\n");

    // Post attendance to chat group
    try {
      await supabase.from("chat_messages").insert({
        chat_group_id: group.id,
        sender_id: user.id,
        content: attendanceText,
        message_type: "system",
      });
    } catch (err) {
      console.error("Failed to post attendance:", err);
    }

    // Generate meeting summary via Google Gemini AI
    try {
      setIsGeneratingSummary(true);
      
      let summary = "";
      
      // Try AI-powered summary first
      try {
        const { data, error } = await supabase.functions.invoke("meeting-summary", {
          body: {
            chatMessages: chatMessages.slice(-100).map((m: any) => ({
              fromName: m.senderName || "Unknown",
              content: m.content || "",
            })),
            callType: type,
            groupName: group.name,
            hostName: userName,
            duration: callDuration,
            participants: participantEntries.map((p: any) => ({
              name: p.name,
              duration: p.duration,
            })),
          },
        });
        if (!error && data?.summary) {
          summary = data.summary;
        }
      } catch (aiErr) {
        console.warn("Gemini meeting summary unavailable, using local:", aiErr);
      }

      // Fallback to local summary
      if (!summary) {
        const msgCount = chatMessages.length;
        const uniqueSenders = new Set(chatMessages.map((m: any) => m.senderName || m.sender_id)).size;
        summary = `MEETING SUMMARY\n\nGroup: ${group.name}\nType: ${type === "video" ? "Video Call" : "Voice Call"}\nHost: ${userName}\nDuration: ${callDuration}\nParticipants: ${participantEntries.length}\nMessages exchanged: ${msgCount}\nActive contributors: ${uniqueSenders}\n`;
        
        if (participantEntries.length > 0) {
          summary += `\nAttendance:\n`;
          participantEntries.forEach((p: any) => {
            summary += `- ${p.name} (joined for ${p.duration})\n`;
          });
        }
        
        if (msgCount > 0) {
          summary += `\nKey topics discussed:\n`;
          const words = new Map<string, number>();
          chatMessages.slice(-200).forEach((m: any) => {
            const content = m.content || "";
            content.split(/\s+/).forEach((w: string) => {
              const clean = w.toLowerCase().replace(/[^a-z]/g, "");
              if (clean.length > 4) words.set(clean, (words.get(clean) || 0) + 1);
            });
          });
          Array.from(words.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5).forEach(([word, count]) => {
            summary += `- "${word}" (mentioned ${count} times)\n`;
          });
        }
      }

      await supabase.from("chat_messages").insert({
        chat_group_id: group.id,
        sender_id: user.id,
        content: summary,
        message_type: "system",
      });
    } catch (err) {
      console.error("Failed to generate meeting summary:", err);
      try {
        await supabase.from("chat_messages").insert({
          chat_group_id: group.id,
          sender_id: user.id,
          content: `MEETING SUMMARY\n\nDuration: ${callDuration} | Participants: ${participantEntries.length}`,
          message_type: "system",
        });
      } catch {}
    } finally {
      setIsGeneratingSummary(false);
    }
  }, [user, userName, group.id, group.name, type, duration, participants, chatMessages]);

  const handleEndForAll = useCallback(async () => {
    try {
      // Post attendance before ending
      await postAttendanceToChat();

      await supabase
        .from("active_calls" as any)
        .update({ is_active: false, ended_at: new Date().toISOString() })
        .eq("chat_group_id", group.id)
        .eq("is_active", true);

      toast({ title: "Call Ended", description: "The call has been ended for all participants. Attendance and summary posted to chat." });
      setShowEndForAll(false);
      onClose();
    } catch (err) {
      console.error("Error ending call for all:", err);
      toast({ title: "Error", description: "Could not end the call.", variant: "destructive" });
    }
  }, [group.id, onClose, postAttendanceToChat]);

  const handleGrantScreenShare = useCallback((participantId: string, participantName: string) => {
    setScreenSharePermission(participantId, true);
    toast({ title: "Permission Granted", description: `${participantName} can now share their screen.` });
  }, [setScreenSharePermission]);

  const handleRevokeScreenShare = useCallback((participantId: string, participantName: string) => {
    setScreenSharePermission(participantId, false);
    toast({ title: "Permission Revoked", description: `${participantName} can no longer share their screen.` });
  }, [setScreenSharePermission]);

  const formatDuration = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hrs > 0) {
      return `${hrs.toString().padStart(2, "0")}:${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
    }
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const participantCount = participants.size + 1;

  // Show the video layout for video calls, OR whenever anyone is screen sharing
  // (so screen shares are visible even during voice calls).
  const remoteScreenSharing = Array.from(participants.values()).some(
    (p) => p.isScreenSharing
  );
  const showVideoLayout = type === "video" || isScreenSharing || remoteScreenSharing;

  return (
    <>
      <Dialog open={isOpen} onOpenChange={() => onClose()}>
        <DialogContent className={`${isFullscreen ? "max-w-full w-full h-full max-h-full rounded-none" : "max-w-4xl w-[95vw] h-[85vh] max-h-[800px]"} p-0 overflow-hidden`}>
          <div ref={dialogContainerRef} className="relative h-full flex flex-col bg-background overflow-y-auto scrollbar-thin scrollbar-thumb-muted-foreground/20 scrollbar-track-transparent">
            {/* Header */}
            <DialogHeader className="p-4 bg-card border-b border-border z-10">
              <div className="flex items-center justify-between">
                <div className="w-10" />
                <DialogTitle className="text-foreground text-center flex-1">
                  {group.name} — {type === "video" ? "Video" : "Voice"} Call
                </DialogTitle>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={toggleFullscreen}
                  title={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
                >
                  {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
                </Button>
              </div>
            </DialogHeader>

            {/* Main content - scrollable */}
            <div className="flex-1 overflow-y-auto bg-background/95 flex flex-col scrollbar-thin scrollbar-thumb-muted-foreground/20 scrollbar-track-transparent">
              {connectionState === "connecting" && (
                <div className="flex flex-col items-center justify-center h-full gap-4">
                  <Loader2 className="h-12 w-12 text-primary animate-spin" />
                  <p className="text-foreground text-lg">Starting call...</p>
                  <p className="text-muted-foreground text-sm">Setting up your microphone{type === "video" ? " and camera" : ""}</p>
                </div>
              )}

              {connectionState === "failed" && (
                <div className="flex flex-col items-center justify-center h-full gap-4 px-4">
                  <PhoneOff className="h-12 w-12 text-destructive" />
                  <p className="text-foreground text-lg">Failed to start call</p>
                  <p className="text-muted-foreground text-sm text-center max-w-md">{error}</p>
                  <Button variant="outline" onClick={onClose}>Close</Button>
                </div>
              )}

              {(connectionState === "connected" || connectionState === "connecting") && (
                <>
                  {mediaWarning && (
                    <div className="flex items-center gap-2 px-4 py-2 bg-accent border-b border-border">
                      <MicOff className="h-4 w-4 text-muted-foreground shrink-0" />
                      <p className="text-xs text-muted-foreground">{mediaWarning}</p>
                    </div>
                  )}

                  {!screenShareAllowed && (
                    <div className="flex items-center gap-2 px-4 py-1.5 bg-muted border-b border-border">
                      <Lock className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <p className="text-xs text-muted-foreground">Screen sharing is restricted by the host.</p>
                    </div>
                  )}

                  {/* Hand raise notifications */}
                  {handRaisedUsers.size > 0 && (
                    <div className="flex items-center gap-2 px-4 py-1.5 bg-accent/80 border-b border-border">
                      <Hand className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                      <p className="text-xs text-foreground">
                        <span className="font-medium">
                          {Array.from(handRaisedUsers.values()).join(", ")}
                        </span>
                        {handRaisedUsers.size === 1 ? " raised their hand" : " raised their hands"}
                      </p>
                    </div>
                  )}

                  {/* Participant grid + sidebars */}
                  <div className="flex-1 overflow-hidden flex min-h-0">
                    <div className="flex-1 overflow-y-auto p-3 scrollbar-thin scrollbar-thumb-muted-foreground/20 scrollbar-track-transparent">
                      {showVideoLayout ? (
                        <VideoGrid
                          localStream={displayStream}
                          participants={participants}
                          userName={userName}
                          isMuted={isMuted}
                          isVideoOff={isVideoOff}
                          isScreenSharing={isScreenSharing}
                          isHost={isHost}
                          isHandRaised={isHandRaised}
                          handRaisedUsers={handRaisedUsers}
                          onGrantScreenShare={handleGrantScreenShare}
                          onRevokeScreenShare={handleRevokeScreenShare}
                        />
                      ) : (
                        <VoiceGrid
                          participants={participants}
                          userName={userName}
                          isMuted={isMuted}
                          isHost={isHost}
                          isHandRaised={isHandRaised}
                          handRaisedUsers={handRaisedUsers}
                          onGrantScreenShare={handleGrantScreenShare}
                          onRevokeScreenShare={handleRevokeScreenShare}
                        />
                      )}
                    </div>

                    {/* Participant sidebar */}
                    {showParticipants && (
                      <ParticipantSidebar
                        participants={participants}
                        userName={userName}
                        isMuted={isMuted}
                        isHost={isHost}
                        isHandRaised={isHandRaised}
                        handRaisedUsers={handRaisedUsers}
                        members={members}
                        onClose={() => setShowParticipants(false)}
                        onGrantScreenShare={handleGrantScreenShare}
                        onRevokeScreenShare={handleRevokeScreenShare}
                      />
                    )}

                    {/* In-call chat sidebar */}
                    {showChat && user && (
                      <InCallChat
                        messages={chatMessages}
                        onSend={sendCallChatMessage}
                        onClose={() => setShowChat(false)}
                        currentUserId={user.id}
                      />
                    )}
                  </div>

                  {/* Status bar */}
                  <div className="text-center py-1">
                    <span className="text-muted-foreground text-xs">
                      {participantCount} participant{participantCount !== 1 ? "s" : ""} · {formatDuration(duration)}
                    </span>
                  </div>

                  {/* Controls - scrollable horizontally */}
                  <div className="p-4 sm:p-6 bg-card border-t border-border">
                    <div className="flex items-center justify-center gap-2 sm:gap-3 overflow-x-auto pb-1">
                      <Button
                        variant={isSpeakerOff ? "destructive" : "secondary"}
                        size="icon"
                        className="h-11 w-11 sm:h-14 sm:w-14 rounded-full shrink-0"
                        onClick={toggleSpeaker}
                        title={isSpeakerOff ? "Unmute speaker" : "Mute speaker"}
                      >
                        {isSpeakerOff ? <VolumeX className="h-5 w-5 sm:h-6 sm:w-6" /> : <Volume2 className="h-5 w-5 sm:h-6 sm:w-6" />}
                      </Button>

                      <Button
                        variant={isMuted ? "destructive" : "secondary"}
                        size="icon"
                        className="h-11 w-11 sm:h-14 sm:w-14 rounded-full shrink-0"
                        onClick={toggleMute}
                        title={isMuted ? "Unmute" : "Mute"}
                      >
                        {isMuted ? <MicOff className="h-5 w-5 sm:h-6 sm:w-6" /> : <Mic className="h-5 w-5 sm:h-6 sm:w-6" />}
                      </Button>

                      {type === "video" && (
                        <Button
                          variant={isVideoOff ? "destructive" : "secondary"}
                          size="icon"
                          className="h-11 w-11 sm:h-14 sm:w-14 rounded-full shrink-0"
                          onClick={toggleVideo}
                          title={isVideoOff ? "Turn on camera" : "Turn off camera"}
                        >
                          {isVideoOff ? <VideoOff className="h-5 w-5 sm:h-6 sm:w-6" /> : <Video className="h-5 w-5 sm:h-6 sm:w-6" />}
                        </Button>
                      )}

                      {type === "video" && (
                        <VirtualBackgroundPicker
                          mode={vbMode}
                          isProcessing={vbProcessing}
                          onBlur={() => { setVbEnabled(true); setBlurMode(); }}
                          onImage={(url) => { setVbEnabled(true); loadBackgroundImage(url); }}
                          onDisable={() => { setVbEnabled(false); disableBackground(); }}
                        >
                          <Button
                            variant={vbMode !== "none" ? "default" : "secondary"}
                            size="icon"
                            className="h-11 w-11 sm:h-14 sm:w-14 rounded-full shrink-0"
                            title="Virtual background"
                          >
                            <ImageIcon className="h-5 w-5 sm:h-6 sm:w-6" />
                          </Button>
                        </VirtualBackgroundPicker>
                      )}

                      <Button
                        variant={isScreenSharing ? "destructive" : "secondary"}
                        size="icon"
                        className="h-11 w-11 sm:h-14 sm:w-14 rounded-full shrink-0"
                        onClick={() => {
                          if (!screenShareAllowed && !isHost) {
                            toast({ title: "Restricted", description: "The host has not granted you screen sharing permission.", variant: "destructive" });
                            return;
                          }
                          toggleScreenShare();
                        }}
                        title={!screenShareAllowed && !isHost ? "Screen sharing restricted" : isScreenSharing ? "Stop sharing" : "Share screen"}
                      >
                        {isScreenSharing ? <MonitorOff className="h-5 w-5 sm:h-6 sm:w-6" /> : <Monitor className="h-5 w-5 sm:h-6 sm:w-6" />}
                      </Button>

                      {/* Hand raise */}
                      <Button
                        variant={isHandRaised ? "default" : "secondary"}
                        size="icon"
                        className={`h-11 w-11 sm:h-14 sm:w-14 rounded-full shrink-0 ${isHandRaised ? "bg-amber-500 hover:bg-amber-600 text-amber-950" : ""}`}
                        onClick={toggleHandRaise}
                        title={isHandRaised ? "Lower hand" : "Raise hand"}
                      >
                        <Hand className="h-5 w-5 sm:h-6 sm:w-6" />
                      </Button>

                      {/* Chat */}
                      <div className="relative shrink-0">
                        <Button
                          variant={showChat ? "default" : "secondary"}
                          size="icon"
                          className="h-11 w-11 sm:h-14 sm:w-14 rounded-full"
                          onClick={() => { setShowChat((v) => !v); if (showParticipants) setShowParticipants(false); }}
                          title="In-call chat"
                        >
                          <MessageSquare className="h-5 w-5 sm:h-6 sm:w-6" />
                        </Button>
                        {chatMessages.length > 0 && !showChat && (
                          <Badge className="absolute -top-1 -right-1 h-5 min-w-[20px] px-1 text-[10px] bg-primary text-primary-foreground">
                            {chatMessages.length}
                          </Badge>
                        )}
                      </div>

                      {/* Fullscreen */}
                      <Button
                        variant="secondary"
                        size="icon"
                        className="h-11 w-11 sm:h-14 sm:w-14 rounded-full shrink-0"
                        onClick={toggleFullscreen}
                        title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
                      >
                        {isFullscreen ? <Minimize className="h-5 w-5 sm:h-6 sm:w-6" /> : <Maximize className="h-5 w-5 sm:h-6 sm:w-6" />}
                      </Button>

                      {/* Participants panel toggle */}
                      <Button
                        variant={showParticipants ? "default" : "secondary"}
                        size="icon"
                        className="h-11 w-11 sm:h-14 sm:w-14 rounded-full shrink-0"
                        onClick={() => { setShowParticipants((v) => !v); if (showChat) setShowChat(false); }}
                        title="Participants"
                      >
                        <Users className="h-5 w-5 sm:h-6 sm:w-6" />
                      </Button>

                      {/* Leave call */}
                      <Button
                        variant="destructive"
                        size="icon"
                        className="h-12 w-12 sm:h-16 sm:w-16 rounded-full shrink-0"
                        onClick={onClose}
                        title="Leave call"
                      >
                        <PhoneOff className="h-6 w-6 sm:h-7 sm:w-7" />
                      </Button>

                      {/* End call for all (host/admin only) */}
                      {isHost && participants.size > 0 && (
                        <Button
                          variant="destructive"
                          size="icon"
                          className="h-11 w-11 sm:h-14 sm:w-14 rounded-full shrink-0 bg-destructive/80 hover:bg-destructive"
                          onClick={() => setShowEndForAll(true)}
                          title="End call for everyone"
                        >
                          <UserX className="h-5 w-5 sm:h-6 sm:w-6" />
                        </Button>
                      )}
                    </div>
                    {isHost && participants.size > 0 && (
                      <p className="text-center text-[10px] text-muted-foreground mt-2">
                        You are the host. Right-click participant tiles to manage screen sharing permissions.
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* End for All Confirmation */}
      <AlertDialog open={showEndForAll} onOpenChange={setShowEndForAll}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-destructive" />
              End Call for Everyone?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This will immediately disconnect all {participantCount} participants from the call. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleEndForAll} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              End for Everyone
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** Participant sidebar panel */
function ParticipantSidebar({
  participants,
  userName,
  isMuted,
  isHost,
  isHandRaised,
  handRaisedUsers,
  members,
  onClose,
  onGrantScreenShare,
  onRevokeScreenShare,
}: {
  participants: Map<string, Participant>;
  userName: string;
  isMuted: boolean;
  isHost: boolean;
  isHandRaised: boolean;
  handRaisedUsers: Map<string, string>;
  members: ChatGroupMember[];
  onClose: () => void;
  onGrantScreenShare: (id: string, name: string) => void;
  onRevokeScreenShare: (id: string, name: string) => void;
}) {
  // Build a lookup of member roles from the chat group
  const memberRoles = new Map<string, string>();
  members.forEach((m) => {
    memberRoles.set(m.user_id, m.role || "member");
  });

  return (
    <div className="w-64 sm:w-72 border-l border-border bg-card flex flex-col shrink-0 animate-in slide-in-from-right-4 duration-200">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border">
        <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
          <Users className="h-4 w-4" />
          Participants ({participants.size + 1})
        </h3>
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {/* Self */}
        <div className="flex items-center gap-3 px-3 py-2 rounded-md bg-muted/50">
          <Avatar className="h-8 w-8 shrink-0">
            <AvatarFallback className="bg-primary/20 text-primary text-xs">
              {userName.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-medium text-foreground truncate">You</span>
              {isHost && <Crown className="h-3.5 w-3.5 text-amber-500 shrink-0" />}
            </div>
            <span className="text-[10px] text-muted-foreground">{isHost ? "Host" : "Participant"}</span>
          </div>
          {isMuted && <MicOff className="h-3.5 w-3.5 text-destructive shrink-0" />}
          {isHandRaised && <Hand className="h-3.5 w-3.5 text-amber-500 shrink-0" />}
        </div>

        {/* Remote participants */}
        {Array.from(participants.values()).map((p) => {
          const role = memberRoles.get(p.id) || "member";
          const isGroupAdmin = role === "admin";

          return (
            <div key={p.id} className="flex items-center gap-3 px-3 py-2 rounded-md hover:bg-muted/50 transition-colors group">
              <div className="relative shrink-0">
                <Avatar className="h-8 w-8">
                  <AvatarFallback className="bg-primary/20 text-primary text-xs">
                    {p.name.slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                {p.isSpeaking && (
                  <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-primary border-2 border-card" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-medium text-foreground truncate">{p.name}</span>
                  {isGroupAdmin && <Crown className="h-3.5 w-3.5 text-amber-500 shrink-0" />}
                </div>
                <span className="text-[10px] text-muted-foreground capitalize">{role}</span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {handRaisedUsers.has(p.id) && <Hand className="h-3.5 w-3.5 text-amber-500" />}
                {p.isMuted && <MicOff className="h-3.5 w-3.5 text-destructive" />}
                {p.isVideoOff && <VideoOff className="h-3.5 w-3.5 text-muted-foreground" />}
              </div>
              {/* Host actions */}
              {isHost && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                      <Monitor className="h-3.5 w-3.5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem onClick={() => onGrantScreenShare(p.id, p.name)} className="gap-2 text-xs">
                      <Share2 className="h-3.5 w-3.5" />
                      Grant Screen Share
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onRevokeScreenShare(p.id, p.name)} className="gap-2 text-xs text-destructive">
                      <Lock className="h-3.5 w-3.5" />
                      Revoke Screen Share
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Participant permission dropdown for host */

/** Participant permission dropdown for host */
function ParticipantActions({
  participant,
  isHost,
  onGrant,
  onRevoke,
  children,
}: {
  participant: Participant;
  isHost: boolean;
  onGrant: (id: string, name: string) => void;
  onRevoke: (id: string, name: string) => void;
  children: React.ReactNode;
}) {
  if (!isHost) return <>{children}</>;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <div className="cursor-pointer">{children}</div>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center" className="w-48">
        <DropdownMenuItem onClick={() => onGrant(participant.id, participant.name)} className="gap-2">
          <Share2 className="h-4 w-4" />
          Grant Screen Share
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onRevoke(participant.id, participant.name)} className="gap-2 text-destructive">
          <Lock className="h-4 w-4" />
          Revoke Screen Share
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Local participant tile (used in grid and featured layouts) */
function LocalTile({
  localStream,
  userName,
  isMuted,
  isVideoOff,
  isScreenSharing,
  isHandRaised,
  compact = false,
}: {
  localStream: MediaStream | null;
  userName: string;
  isMuted: boolean;
  isVideoOff: boolean;
  isScreenSharing?: boolean | undefined;
  isHandRaised: boolean;
  compact?: boolean | undefined;
}) {
  return (
    <div className="relative rounded-lg overflow-hidden bg-muted border border-border w-full h-full transition-all duration-300 ease-out">
      {localStream && (!isVideoOff || isScreenSharing) ? (
        <LocalVideo stream={localStream} mirror={!isScreenSharing} />
      ) : (
        <div className="flex items-center justify-center h-full">
          <Avatar className={compact ? "h-10 w-10" : "h-20 w-20"}>
            <AvatarFallback className="bg-primary/20 text-primary text-xl">
              {userName.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
        </div>
      )}
      <div className="absolute bottom-2 left-2 flex items-center gap-1 bg-background/80 rounded-md px-2 py-1">
        <span className="text-xs text-foreground font-medium truncate max-w-[100px]">
          {isScreenSharing ? "You · Sharing" : "You"}
        </span>
        {isMuted && <MicOff className="h-3 w-3 text-destructive" />}
        {isHandRaised && <Hand className="h-3 w-3 text-amber-500" />}
      </div>
      {isScreenSharing && (
        <div className="absolute top-2 left-2 flex items-center gap-1 bg-primary text-primary-foreground rounded-md px-2 py-0.5">
          <Monitor className="h-3 w-3" />
          <span className="text-[10px] font-semibold">Screen</span>
        </div>
      )}
    </div>
  );
}

/** Remote participant tile (used in grid and featured layouts) */
function RemoteTile({
  participant: p,
  handRaisedUsers,
  isHost,
  onGrantScreenShare,
  onRevokeScreenShare,
}: {
  participant: Participant;
  handRaisedUsers: Map<string, string>;
  isHost: boolean;
  onGrantScreenShare: (id: string, name: string) => void;
  onRevokeScreenShare: (id: string, name: string) => void;
}) {
  return (
    <ParticipantActions
      participant={p}
      isHost={isHost}
      onGrant={onGrantScreenShare}
      onRevoke={onRevokeScreenShare}
    >
      <div className="relative rounded-lg overflow-hidden bg-muted border border-border w-full h-full transition-all duration-300 ease-out">
        {p.stream && (!p.isVideoOff || p.isScreenSharing) ? (
          <RemoteVideo stream={p.stream} contain={p.isScreenSharing} />
        ) : (
          <div className="flex items-center justify-center h-full">
            <Avatar className="h-20 w-20">
              <AvatarFallback className="bg-primary/20 text-primary text-xl">
                {p.name.slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            {/* Keep audio flowing even when this peer's video is off */}
            {p.stream && <RemoteAudio stream={p.stream} />}
          </div>
        )}
        <div className="absolute bottom-2 left-2 flex items-center gap-1 bg-background/80 rounded-md px-2 py-1">
          <span className="text-xs text-foreground font-medium truncate max-w-[100px]">{p.name}</span>
          {p.isMuted && <MicOff className="h-3 w-3 text-destructive" />}
          {handRaisedUsers.has(p.id) && <Hand className="h-3 w-3 text-amber-500" />}
        </div>
        {p.isScreenSharing && (
          <div className="absolute top-2 left-2 flex items-center gap-1 bg-primary text-primary-foreground rounded-md px-2 py-0.5">
            <Monitor className="h-3 w-3" />
            <span className="text-[10px] font-semibold">Screen</span>
          </div>
        )}
        {p.isSpeaking && (
          <div className="absolute inset-0 border-2 border-primary rounded-lg pointer-events-none" />
        )}
      </div>
    </ParticipantActions>
  );
}

/** Video grid with local + remote participants (WhatsApp-style responsive) */
function VideoGrid({
  localStream,
  participants,
  userName,
  isMuted,
  isVideoOff,
  isScreenSharing,
  isHost,
  isHandRaised,
  handRaisedUsers,
  onGrantScreenShare,
  onRevokeScreenShare,
}: {
  localStream: MediaStream | null;
  participants: Map<string, Participant>;
  userName: string;
  isMuted: boolean;
  isVideoOff: boolean;
  isScreenSharing?: boolean | undefined;
  isHost: boolean;
  isHandRaised: boolean;
  handRaisedUsers: Map<string, string>;
  onGrantScreenShare: (id: string, name: string) => void;
  onRevokeScreenShare: (id: string, name: string) => void;
}) {
  const remotes = Array.from(participants.values());
  const layout = computeVideoGridLayout(remotes.length + 1);

  const localTile = (
    <LocalTile
      localStream={localStream}
      userName={userName}
      isMuted={isMuted}
      isVideoOff={isVideoOff}
      isScreenSharing={isScreenSharing}
      isHandRaised={isHandRaised}
    />
  );

  // 1:1 featured layout — remote peer full-bleed, local camera as a floating PiP.
  if (layout.featured && remotes.length === 1) {
    return (
      <div className="relative h-full w-full transition-all duration-300 ease-out">
        <RemoteTile
          participant={remotes[0]!}
          handRaisedUsers={handRaisedUsers}
          isHost={isHost}
          onGrantScreenShare={onGrantScreenShare}
          onRevokeScreenShare={onRevokeScreenShare}
        />
        <div className="absolute bottom-3 right-3 w-24 sm:w-40 aspect-[3/4] sm:aspect-video rounded-lg overflow-hidden shadow-xl ring-2 ring-background transition-all duration-300 ease-out">
          <LocalTile
            localStream={localStream}
            userName={userName}
            isMuted={isMuted}
            isVideoOff={isVideoOff}
            isScreenSharing={isScreenSharing}
            isHandRaised={isHandRaised}
            compact
          />
        </div>
      </div>
    );
  }

  return (
    <div className={`grid gap-2 h-full auto-rows-fr transition-all duration-300 ease-out ${layout.containerClass}`}>
      {localTile}
      {remotes.map((p) => (
        <RemoteTile
          key={p.id}
          participant={p}
          handRaisedUsers={handRaisedUsers}
          isHost={isHost}
          onGrantScreenShare={onGrantScreenShare}
          onRevokeScreenShare={onRevokeScreenShare}
        />
      ))}
    </div>
  );
}


/** Voice-only grid with avatar circles */
function VoiceGrid({
  participants,
  userName,
  isMuted,
  isHost,
  isHandRaised,
  handRaisedUsers,
  onGrantScreenShare,
  onRevokeScreenShare,
}: {
  participants: Map<string, Participant>;
  userName: string;
  isMuted: boolean;
  isHost: boolean;
  isHandRaised: boolean;
  handRaisedUsers: Map<string, string>;
  onGrantScreenShare: (id: string, name: string) => void;
  onRevokeScreenShare: (id: string, name: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-6 h-full">
      {/* Self */}
      <div className="flex flex-col items-center gap-2">
        <div className="relative">
          <Avatar className="h-20 w-20 sm:h-24 sm:w-24">
            <AvatarFallback className="bg-primary/20 text-primary text-xl">
              {userName.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          {isMuted && (
            <div className="absolute -bottom-1 -right-1 bg-destructive rounded-full p-1">
              <MicOff className="h-3 w-3 text-destructive-foreground" />
            </div>
          )}
          {isHandRaised && (
            <div className="absolute -top-1 -right-1 bg-amber-500 rounded-full p-1">
              <Hand className="h-3 w-3 text-amber-950" />
            </div>
          )}
        </div>
        <p className="text-foreground text-sm font-medium">You</p>
      </div>

      {/* Remote */}
      {Array.from(participants.values()).map((p) => (
        <ParticipantActions
          key={p.id}
          participant={p}
          isHost={isHost}
          onGrant={onGrantScreenShare}
          onRevoke={onRevokeScreenShare}
        >
          <div className="flex flex-col items-center gap-2">
            <div className="relative">
              <Avatar className={`h-20 w-20 sm:h-24 sm:w-24 ${p.isSpeaking ? "ring-2 ring-primary ring-offset-2 ring-offset-background" : ""}`}>
                <AvatarFallback className="bg-primary/20 text-primary text-xl">
                  {p.name.slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              {p.isMuted && (
                <div className="absolute -bottom-1 -right-1 bg-destructive rounded-full p-1">
                  <MicOff className="h-3 w-3 text-destructive-foreground" />
                </div>
              )}
              {handRaisedUsers.has(p.id) && (
                <div className="absolute -top-1 -right-1 bg-amber-500 rounded-full p-1">
                  <Hand className="h-3 w-3 text-amber-950" />
                </div>
              )}
            </div>
            <p className="text-foreground text-sm font-medium truncate max-w-[120px]">{p.name}</p>
            {p.isSpeaking && (
              <div className="flex gap-1">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="w-1.5 h-3 bg-primary rounded-full animate-pulse" style={{ animationDelay: `${i * 0.15}s` }} />
                ))}
              </div>
            )}
            {p.stream && <RemoteAudio stream={p.stream} />}
          </div>
        </ParticipantActions>
      ))}
    </div>
  );
}

/** Local video element (muted to avoid echo) */
function LocalVideo({ stream, mirror = true }: { stream: MediaStream; mirror?: boolean | undefined }) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted
      className={`w-full h-full ${mirror ? "object-cover" : "object-contain bg-black"}`}
      style={mirror ? { transform: "scaleX(-1)" } : undefined}
    />
  );
}

/** Remote video/audio element */
function RemoteVideo({ stream, contain = false }: { stream: MediaStream; contain?: boolean | undefined }) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      className={`w-full h-full ${contain ? "object-contain bg-black" : "object-cover"}`}
    />
  );
}

/** Audio-only element for voice calls */
function RemoteAudio({ stream }: { stream: MediaStream }) {
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (audioRef.current && stream) {
      audioRef.current.srcObject = stream;
    }
  }, [stream]);

  return <audio ref={audioRef} autoPlay playsInline />;
}

/** Active call banner shown inside chat when someone else starts a call */
export function ActiveCallBanner({
  groupId,
  onJoin,
}: {
  groupId: string;
  onJoin: (callType: "voice" | "video") => void;
}) {
  const { user } = useAuth();
  const [activeCall, setActiveCall] = useState<any>(null);
  const [callerName, setCallerName] = useState("");

  useEffect(() => {
    if (!groupId) return;

    const fetchActiveCall = async () => {
      const { data } = await supabase
        .from("active_calls" as any)
        .select("*")
        .eq("chat_group_id", groupId)
        .eq("is_active", true)
        .maybeSingle();

      if (data) {
        setActiveCall(data);
        const { data: profile } = await supabase
          .from("profiles")
          .select("first_name, last_name")
          .eq("user_id", (data as any).started_by)
          .single();
        if (profile) setCallerName(`${profile.first_name} ${profile.last_name}`.trim());
      } else {
        setActiveCall(null);
      }
    };

    fetchActiveCall();

    const channel = supabase
      .channel(`active-calls-${groupId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "active_calls", filter: `chat_group_id=eq.${groupId}` }, () => {
        fetchActiveCall();
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [groupId]);

  if (!activeCall || (activeCall as any).started_by === user?.id) return null;

  const callType = (activeCall as any).call_type as "voice" | "video";

  return (
    <div className="flex items-center gap-3 px-4 py-2 bg-primary/10 border-b border-primary/20 animate-in slide-in-from-top">
      <div className="flex items-center gap-2 flex-1 min-w-0">
        <div className="relative">
          <Phone className="h-4 w-4 text-primary" />
          <span className="absolute -top-0.5 -right-0.5 h-2 w-2 bg-green-500 rounded-full animate-pulse" />
        </div>
        <p className="text-sm text-foreground truncate">
          <span className="font-medium">{callerName || "Someone"}</span>
          {" started a "}
          <span className="font-medium">{callType} call</span>
        </p>
      </div>
      <Button size="sm" variant="default" className="shrink-0 gap-1.5" onClick={() => onJoin(callType)}>
        <Phone className="h-3.5 w-3.5" />
        Join
      </Button>
    </div>
  );
}
