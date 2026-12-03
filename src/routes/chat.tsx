import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft, AudioLines, BadgeCheck, Bell, CircleHelp, Download, Hash, ImagePlus, LoaderCircle, Reply,
  LogOut, Menu, MessageCircle, MoreHorizontal, Plus, Search, Send, Smile, Trash2, Users, X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { copichatSupabase } from "@/integrations/supabase/copichat";

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
type Person = { user_id: string; display_name: string; chat_number: string; avatar_path: string | null; is_friend: boolean; is_bot?: boolean; is_verified?: boolean };
type ChatProfile = { user_id: string; nickname: string; chat_number: string; avatar_path: string | null; is_verified?: boolean };
type FriendRequest = { id: string; sender_id: string; recipient_id: string; status: string; sender_nickname: string; sender_number: string; recipient_nickname: string; recipient_number: string };
type GroupJoinRequest = { id: string; room_id: string; user_id: string; room_name: string; nickname: string; chat_number: string };
type PublicGroup = { room_id: string; room_name: string; member_count: number; requested: boolean };
type RoomMember = { user_id: string; nickname: string; chat_number: string; avatar_path: string | null; member_role: string; joined_at: string; is_verified?: boolean };
type UnreadCount = { room_id: string; unread_count: number };
type Room = { id: string; name: string; kind: "group" | "direct"; created_at: string; joinedAt?: string; otherUserId?: string; label?: string; myRole?: string };
type ReplyPreview = { id: string; sender_id: string; content: string; media_type: string | null };
type ChatMessage = { id: string; room_id?: string; user_id?: string; sender_id: string; content: string; message_type?: "user" | "system"; media_path: string | null; media_type: string | null; reply_to?: string | null; replyTarget?: ReplyPreview | null; created_at: string; mediaUrl?: string | null };
type SupportMessage = { id: string; user_id: string; sender: "user" | "admin"; message: string; created_at: string };

const emojis = ["😀", "😂", "😍", "😊", "👍", "🙏", "❤️", "🎉", "🔥", "👋", "✅", "🤝"];

export const Route = createFileRoute("/chat")({
  head: () => ({
    meta: [
      { title: "CopiChat" },
      { name: "description", content: "CopiChat team messaging." },
      { name: "theme-color", content: "#0ea5e9" },
    ],
    links: [
      { rel: "manifest", href: "/chat/manifest.webmanifest" },
      { rel: "icon", href: "/chat/copichat-icon.svg", type: "image/svg+xml" },
    ],
  }),
  component: CopiChat,
});

function VerifiedBadge({ verified }: { verified?: boolean }) {
  if (!verified) return null;
  return <BadgeCheck aria-label="Verified on Copitred" title="Verified on Copitred" strokeWidth={2.5} className="inline-block h-[18px] w-[18px] shrink-0 fill-[#1877F2] text-white" />;
}

function CopiChat() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [user, setUser] = useState<any>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [needsActivation, setNeedsActivation] = useState(false);
  const [profile, setProfile] = useState<ChatProfile | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [activeRoom, setActiveRoom] = useState<Room | null>(null);
  const [roomDetailsOpen, setRoomDetailsOpen] = useState(false);
  const [roomMembers, setRoomMembers] = useState<RoomMember[]>([]);
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>([]);
  const [unreadByRoom, setUnreadByRoom] = useState<Record<string, number>>({});
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [replyTarget, setReplyTarget] = useState<ChatMessage | null>(null);
  const [draft, setDraft] = useState("");
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [openMessageMenuId, setOpenMessageMenuId] = useState<string | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [chooser, setChooser] = useState<"group" | "direct" | "discover-groups" | "friends" | "group-requests" | "add-members" | null>(null);
  const [groupName, setGroupName] = useState("");
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [supportOpen, setSupportOpen] = useState(false);
  const [supportUserId, setSupportUserId] = useState("");
  const [supportDraft, setSupportDraft] = useState("");
  const [recording, setRecording] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [installMessage, setInstallMessage] = useState("");
  const [sendError, setSendError] = useState("");
  const [supportError, setSupportError] = useState("");
  const [friendSearch, setFriendSearch] = useState("");
  const [friendResults, setFriendResults] = useState<Person[]>([]);
  const [addMemberQuery, setAddMemberQuery] = useState("");
  const [addMemberResults, setAddMemberResults] = useState<Person[]>([]);
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [groupJoinRequests, setGroupJoinRequests] = useState<GroupJoinRequest[]>([]);
  const [publicGroups, setPublicGroups] = useState<PublicGroup[]>([]);
  const [profileOpen, setProfileOpen] = useState(false);
  const [nicknameDraft, setNicknameDraft] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const [avatarInputKey, setAvatarInputKey] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const messageComposer = useRef<HTMLTextAreaElement>(null);
  const messageList = useRef<HTMLDivElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const recordedParts = useRef<Blob[]>([]);
  const audioContext = useRef<AudioContext | null>(null);
  const logoClicks = useRef<number[]>([]);

  useEffect(() => {
    setNotificationsEnabled(window.localStorage.getItem("copichat-notifications") === "on");
  }, []);

  useEffect(() => {
    const { data: authSubscription } = copichatSupabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setAuthChecked(true);
      if (!session) navigate({ to: "/chat/login", replace: true });
    });
    void copichatSupabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
      setAuthChecked(true);
      if (!data.session) navigate({ to: "/chat/login", replace: true });
    });
    const onInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onInstall);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/chat/sw.js", { scope: "/chat/" }).catch(() => undefined);
    }
    return () => {
      authSubscription.subscription.unsubscribe();
      window.removeEventListener("beforeinstallprompt", onInstall);
    };
  }, [navigate]);

  async function refreshUnreadCounts() {
    const { data, error } = await copichatSupabase.rpc("copichat_get_unread_counts");
    if (error) return;
    const counts: Record<string, number> = {};
    (data ?? []).forEach((row: UnreadCount) => { counts[row.room_id] = Number(row.unread_count); });
    setUnreadByRoom(counts);
  }

  async function markRoomRead(roomId: string) {
    setUnreadByRoom((current) => { const next = { ...current }; delete next[roomId]; return next; });
    await copichatSupabase.rpc("copichat_mark_room_read", { _room: roomId });
    await refreshUnreadCounts();
  }

  function playNotificationSound() {
    if (!notificationsEnabled) return;
    try {
      const context = audioContext.current ?? new AudioContext();
      audioContext.current = context;
      if (context.state === "suspended") void context.resume();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.14, context.currentTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.18);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.19);
    } catch { /* Audio can be unavailable or blocked by browser settings. */ }
  }

  async function enableNotifications() {
    try {
      audioContext.current ??= new AudioContext();
      if (audioContext.current.state === "suspended") await audioContext.current.resume();
    } catch { /* Audio can be unavailable; browser notifications may still work. */ }
    if ("Notification" in window && Notification.permission === "default") {
      await Notification.requestPermission();
    }
    setNotificationsEnabled(true);
    window.localStorage.setItem("copichat-notifications", "on");
    toast.success("CopiChat message alerts are on.");
    setMenuOpen(false);
  }

  function disableNotifications() {
    setNotificationsEnabled(false);
    window.localStorage.setItem("copichat-notifications", "off");
    toast.message("CopiChat message alerts are off.");
    setMenuOpen(false);
  }

  useEffect(() => {
    if (!user) return;
    void refreshUnreadCounts();
    const channel = copichatSupabase.channel(`copichat-notifications-${user.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "copichat_messages" }, (event: any) => {
        const message = event.new as ChatMessage;
        if (!message?.room_id || message.sender_id === user.id) return;
        if (activeRoom?.id === message.room_id && document.visibilityState === "visible") {
          void markRoomRead(message.room_id);
          return;
        }
        void refreshUnreadCounts();
        const room = rooms.find((item) => item.id === message.room_id);
        const roomName = room?.kind === "group" ? `#${room.name}` : room?.label ?? "Private chat";
        const sender = people.find((person) => person.user_id === message.sender_id)?.display_name ?? "New message";
        if (notificationsEnabled) {
          playNotificationSound();
          if ("Notification" in window && Notification.permission === "granted") {
            new Notification(`${sender} · ${roomName}`, { body: message.content || "Sent an attachment", icon: "/chat/copichat-icon.svg" });
          }
        }
        toast(`${sender} · ${roomName}`, { description: message.content || "Sent an attachment" });
      })
      .subscribe();
    return () => { void copichatSupabase.removeChannel(channel); };
  }, [user?.id, activeRoom?.id, rooms, people, notificationsEnabled]);

  async function refreshWorkspace() {
    const { data: authData } = await copichatSupabase.auth.getSession();
    const currentUser = authData.session?.user;
    if (!currentUser) return;
    setUser(currentUser);
    const { data: hasChatAccount, error: accountError } = await copichatSupabase.rpc("copichat_has_account");
    if (accountError) throw accountError;
    if (!hasChatAccount) {
      setNeedsActivation(true);
      setRooms([]);
      setActiveRoom(null);
      return;
    }
    setNeedsActivation(false);
    const [directory, ownMemberships, roles, ownProfile, requests, ownVerified] = await Promise.all([
      copichatSupabase.rpc("copichat_list_users", { _query: "" }),
      copichatSupabase.from("copichat_members").select("room_id,member_role,joined_at").eq("user_id", currentUser.id),
      copichatSupabase.rpc("copichat_is_admin"),
      copichatSupabase.from("copichat_profiles").select("user_id,nickname,chat_number,avatar_path").eq("user_id", currentUser.id).maybeSingle(),
      copichatSupabase.rpc("copichat_get_friend_requests"),
      copichatSupabase.rpc("copichat_get_my_verified_status"),
    ]);
    if (directory.error) throw directory.error;
    if (ownMemberships.error) throw ownMemberships.error;
    setPeople((directory.data ?? []) as Person[]);
    if (ownProfile.error) throw ownProfile.error;
    setProfile(ownProfile.data ? { ...ownProfile.data, is_verified: Boolean(ownVerified.data) } as ChatProfile : null);
    setNicknameDraft(ownProfile.data?.nickname ?? currentUser.user_metadata?.full_name ?? "");
    if (requests.error) throw requests.error;
    setFriendRequests((requests.data ?? []) as FriendRequest[]);
    if (roles.error) throw roles.error;
    setIsAdmin(Boolean(roles.data));
    const roomIds = (ownMemberships.data ?? []).map((membership: any) => membership.room_id);
    if (roomIds.length === 0) {
      setRooms([]);
      setActiveRoom(null);
      return;
    }
    const [{ data: roomRows, error: roomError }, { data: allMembers, error: memberError }] = await Promise.all([
      copichatSupabase.from("copichat_rooms").select("id,name,kind,created_at").in("id", roomIds).order("created_at", { ascending: false }),
      copichatSupabase.from("copichat_members").select("room_id,user_id").in("room_id", roomIds),
    ]);
    if (roomError) throw roomError;
    if (memberError) throw memberError;
    const personById = new Map((directory.data ?? []).map((person: any) => [person.user_id, person.display_name]));
    const membershipRows = allMembers ?? [];
    const normalizedRooms = (roomRows ?? []).map((row: any) => {
      if (row.kind !== "direct") return row as Room;
      const other = membershipRows.find((member: any) => member.room_id === row.id && member.user_id !== currentUser.id)?.user_id;
      return { ...row, otherUserId: other, label: personById.get(other) ?? "Direct message" } as Room;
    });
    const membershipByRoom = new Map((ownMemberships.data ?? []).map((membership: any) => [membership.room_id, membership]));
    const roomsWithRole = normalizedRooms.map((room: Room) => ({
      ...room,
      myRole: membershipByRoom.get(room.id)?.member_role,
      joinedAt: membershipByRoom.get(room.id)?.joined_at,
    }));
    setRooms(roomsWithRole);
    setActiveRoom((selected) => roomsWithRole.find((room: Room) => room.id === selected?.id) ?? roomsWithRole[0] ?? null);
  }

  useEffect(() => {
    if (!user) return;
    void refreshWorkspace().catch((error) => setSendError(error instanceof Error ? error.message : "Could not load CopiChat."));
    const channel = copichatSupabase.channel(`copichat-members-${user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "copichat_members", filter: `user_id=eq.${user.id}` }, () => void refreshWorkspace())
      .on("postgres_changes", { event: "*", schema: "public", table: "copichat_friend_requests", filter: `recipient_id=eq.${user.id}` }, () => void refreshWorkspace())
      .on("postgres_changes", { event: "*", schema: "public", table: "copichat_friend_requests", filter: `sender_id=eq.${user.id}` }, () => void refreshWorkspace())
      .subscribe();
    return () => { void copichatSupabase.removeChannel(channel); };
  }, [user?.id]);

  async function refreshMessages(room: Room) {
    setLoadingMessages(true);
    let query = copichatSupabase.from("copichat_messages").select("*").eq("room_id", room.id);
    if (room.kind === "group" && room.joinedAt) query = query.gte("created_at", room.joinedAt);
    const { data, error } = await query.order("created_at", { ascending: true }).limit(300);
    setLoadingMessages(false);
    if (error) { setSendError(error.message); return; }
    const replyIds = [...new Set((data ?? []).map((row: any) => row.reply_to).filter(Boolean))];
    const { data: replyRows, error: replyError } = replyIds.length
      ? await copichatSupabase.from("copichat_messages").select("id,sender_id,content,media_type").in("id", replyIds)
      : { data: [], error: null };
    if (replyError) { setLoadingMessages(false); setSendError(replyError.message); return; }
    const repliesById = new Map((replyRows ?? []).map((row: any) => [row.id, row]));
    const rows = await Promise.all((data ?? []).map(async (row: any) => {
      if (!row.media_path) return row as ChatMessage;
      const { data: signed, error: signedError } = await copichatSupabase.storage.from("copichat-media").createSignedUrl(row.media_path, 3600);
      return { ...row, replyTarget: row.reply_to ? repliesById.get(row.reply_to) ?? null : null, mediaUrl: signedError ? null : signed?.signedUrl } as ChatMessage;
    }));
    setMessages(rows.map((row: any) => ({ ...row, replyTarget: row.reply_to ? repliesById.get(row.reply_to) ?? null : null })));
  }

  useEffect(() => {
    if (!activeRoom || !user) { setMessages([]); return; }
    void markRoomRead(activeRoom.id);
    void refreshMessages(activeRoom);
    const channel = copichatSupabase.channel(`copichat-room-${activeRoom.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "copichat_messages", filter: `room_id=eq.${activeRoom.id}` }, () => void refreshMessages(activeRoom))
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "copichat_messages" }, () => void refreshMessages(activeRoom))
      .subscribe();
    return () => { void copichatSupabase.removeChannel(channel); };
  }, [activeRoom?.id, user?.id]);

  useEffect(() => {
    if (messageList.current) messageList.current.scrollTop = messageList.current.scrollHeight;
  }, [messages]);

  useEffect(() => {
    setRoomMembers([]);
    setRoomDetailsOpen(false);
    setReplyTarget(null);
    if (!activeRoom || !user) { setOnlineUserIds([]); return; }
    const channel = copichatSupabase.channel(`copichat-presence-${activeRoom.id}`, {
      config: { presence: { key: user.id } },
    });
    const syncOnlineUsers = () => {
      const ids = Object.values(channel.presenceState()).flatMap((entries: any) => entries.map((entry: any) => entry.user_id as string));
      setOnlineUserIds([...new Set(ids)]);
    };
    channel.on("presence", { event: "sync" }, syncOnlineUsers)
      .on("presence", { event: "join" }, syncOnlineUsers)
      .on("presence", { event: "leave" }, syncOnlineUsers)
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track({ user_id: user.id, nickname: profile?.nickname ?? displayName, online_at: new Date().toISOString() });
          syncOnlineUsers();
        }
      });
    return () => { void copichatSupabase.removeChannel(channel); };
  }, [activeRoom?.id, user?.id, profile?.nickname]);

  const displayName = profile?.nickname || user?.user_metadata?.full_name || user?.email?.split("@")[0] || "there";
  function avatarForUser(userId: string) {
    return avatarUrl(userId === user?.id ? profile?.avatar_path : people.find((person) => person.user_id === userId)?.avatar_path);
  }
  const groupRooms = useMemo(() => rooms.filter((room) => room.kind === "group" && room.name.toLowerCase().includes(search.toLowerCase())), [rooms, search]);
  const directRooms = useMemo(() => rooms.filter((room) => room.kind === "direct" && (room.label ?? "").toLowerCase().includes(search.toLowerCase())), [rooms, search]);

  async function sendText(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeRoom || !user || !draft.trim()) return;
    setSending(true);
    setSendError("");
    const { error } = await copichatSupabase.from("copichat_messages").insert({ room_id: activeRoom.id, sender_id: user.id, content: draft.trim(), reply_to: replyTarget?.id ?? null });
    setSending(false);
    if (error) { setSendError(error.message); return; }
    setDraft("");
    setReplyTarget(null);
    void refreshMessages(activeRoom);
  }

  async function sendMedia(file: File, mediaType: "image" | "audio") {
    if (!activeRoom || !user) return;
    setSending(true);
    setSendError("");
    const ext = file.name.includes(".") ? file.name.split(".").pop()!.replace(/[^a-z0-9]/gi, "") : mediaType === "audio" ? "webm" : "jpg";
    const path = `${activeRoom.id}/${user.id}/${crypto.randomUUID()}.${ext}`;
    const { error: uploadError } = await copichatSupabase.storage.from("copichat-media").upload(path, file, { contentType: file.type || (mediaType === "audio" ? "audio/webm" : "image/jpeg"), upsert: false });
    if (uploadError) { setSending(false); setSendError(uploadError.message); return; }
    const { error } = await copichatSupabase.from("copichat_messages").insert({ room_id: activeRoom.id, sender_id: user.id, content: "", media_path: path, media_type: mediaType, reply_to: replyTarget?.id ?? null });
    setSending(false);
    if (error) { setSendError(error.message); return; }
    setReplyTarget(null);
    void refreshMessages(activeRoom);
  }

  async function openDirect(person: Person) {
    const { data, error } = await copichatSupabase.rpc("copichat_open_direct", { _other_user: person.user_id });
    if (error) { toast.error(error.message); return; }
    await refreshWorkspace();
    const { data: room } = await copichatSupabase.from("copichat_rooms").select("id,name,kind,created_at").eq("id", data).single();
    if (room) setActiveRoom({ ...room, otherUserId: person.user_id, label: person.display_name } as Room);
    setChooser(null);
    setSidebarOpen(false);
  }

  async function createGroup(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { data, error } = await copichatSupabase.rpc("copichat_create_group", { _name: groupName.trim(), _member_ids: selectedMembers });
    if (error) { toast.error(error.message); return; }
    setGroupName("");
    setSelectedMembers([]);
    setChooser(null);
    await refreshWorkspace();
    const [room, membership] = await Promise.all([
      copichatSupabase.from("copichat_rooms").select("id,name,kind,created_at").eq("id", data).single(),
      copichatSupabase.from("copichat_members").select("joined_at,member_role").eq("room_id", data).eq("user_id", user.id).single(),
    ]);
    if (room.data && membership.data) setActiveRoom({ ...room.data, myRole: membership.data.member_role, joinedAt: membership.data.joined_at } as Room);
  }

  useEffect(() => {
    if (chooser !== "friends") return;
    const timeout = window.setTimeout(async () => {
      const { data, error } = await copichatSupabase.rpc("copichat_list_users", { _query: friendSearch.trim() });
      if (error) { toast.error(error.message); return; }
      setFriendResults((data ?? []) as Person[]);
    }, 180);
    return () => window.clearTimeout(timeout);
  }, [chooser, friendSearch]);

  useEffect(() => {
    if (chooser !== "add-members" || !activeRoom) return;
    const timeout = window.setTimeout(async () => {
      const { data, error } = await copichatSupabase.rpc("copichat_list_users", { _query: addMemberQuery.trim() });
      if (error) { toast.error(error.message); return; }
      const inRoom = new Set(roomMembers.map((member) => member.user_id));
      setAddMemberResults(((data ?? []) as Person[]).filter((person) => !inRoom.has(person.user_id)));
    }, 180);
    return () => window.clearTimeout(timeout);
  }, [chooser, activeRoom?.id, addMemberQuery, roomMembers]);

  async function sendFriendRequest(person: Person) {
    const { error } = await copichatSupabase.rpc("copichat_send_friend_request", { _target: person.user_id });
    if (error) toast.error(error.message);
    else toast.success(`Friend request sent to ${person.display_name}.`);
    const { data } = await copichatSupabase.rpc("copichat_list_users", { _query: friendSearch.trim() });
    if (data) setFriendResults(data as Person[]);
  }

  async function reviewFriendRequest(request: FriendRequest, accept: boolean) {
    const { data, error } = await copichatSupabase.rpc("copichat_review_friend_request", { _request: request.id, _accept: accept });
    if (error) { toast.error(error.message); return; }
    await refreshWorkspace();
    if (accept && data) {
      const { data: row } = await copichatSupabase.from("copichat_rooms").select("id,name,kind,created_at").eq("id", data).single();
      if (row) setActiveRoom({ ...row, otherUserId: request.sender_id, label: request.sender_nickname } as Room);
      setChooser(null);
      setSidebarOpen(false);
    }
  }

  async function discoverGroups() {
    const { data, error } = await copichatSupabase.rpc("copichat_list_groups", { _query: search.trim() });
    if (error) toast.error(error.message);
    else setPublicGroups((data ?? []) as PublicGroup[]);
    setChooser("discover-groups");
  }

  async function requestGroupJoin(group: PublicGroup) {
    const { error } = await copichatSupabase.rpc("copichat_request_group_join", { _room: group.room_id });
    if (error) toast.error(error.message);
    else {
      setPublicGroups((current) => current.map((item) => item.room_id === group.room_id ? { ...item, requested: true } : item));
      toast.success(`Join request sent to ${group.room_name} admins.`);
    }
  }

  async function loadJoinRequests(roomId: string) {
    const { data, error } = await copichatSupabase.rpc("copichat_get_group_join_requests", { _room: roomId });
    if (error) toast.error(error.message);
    else setGroupJoinRequests((data ?? []) as GroupJoinRequest[]);
  }

  async function openRoomDetails() {
    if (!activeRoom) return;
    const { data, error } = await copichatSupabase.rpc("copichat_get_room_members", { _room: activeRoom.id });
    if (error) { toast.error(error.message); return; }
    setRoomMembers((data ?? []) as RoomMember[]);
    setRoomDetailsOpen(true);
  }

  async function startAddingGroupMembers() {
    if (!activeRoom) return;
    const { data, error } = await copichatSupabase.rpc("copichat_get_room_members", { _room: activeRoom.id });
    if (error) { toast.error(error.message); return; }
    setRoomMembers((data ?? []) as RoomMember[]);
    setSelectedMembers([]);
    setAddMemberQuery("");
    setRoomDetailsOpen(false);
    setChooser("add-members");
  }

  async function addGroupMembers(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeRoom || selectedMembers.length === 0) return;
    const { error } = await copichatSupabase.rpc("copichat_add_group_members", {
      _room: activeRoom.id,
      _member_ids: selectedMembers,
    });
    if (error) { toast.error(error.message); return; }
    toast.success(`${selectedMembers.length} member${selectedMembers.length === 1 ? "" : "s"} added to ${activeRoom.name}.`);
    setChooser(null);
    setSelectedMembers([]);
    const { data } = await copichatSupabase.rpc("copichat_get_room_members", { _room: activeRoom.id });
    if (data) setRoomMembers(data as RoomMember[]);
  }

  async function reviewGroupJoin(request: GroupJoinRequest, accept: boolean) {
    const { error } = await copichatSupabase.rpc("copichat_review_group_join", { _request: request.id, _accept: accept });
    if (error) { toast.error(error.message); return; }
    setGroupJoinRequests((current) => current.filter((item) => item.id !== request.id));
    if (accept && activeRoom?.id === request.room_id) await refreshWorkspace();
    toast.success(accept ? `${request.nickname} added to ${request.room_name}.` : "Join request declined.");
  }

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !nicknameDraft.trim()) return;
    setProfileSaving(true);
    const { data, error } = await copichatSupabase.from("copichat_profiles")
      .update({ nickname: nicknameDraft.trim() })
      .eq("user_id", user.id)
      .select("user_id,nickname,chat_number,avatar_path")
      .single();
    setProfileSaving(false);
    if (error) { toast.error(error.message); return; }
    setProfile(data as ChatProfile);
    setProfileOpen(false);
    toast.success("CopiChat profile updated.");
  }

  async function uploadAvatar(file: File) {
    if (!user || !["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
      toast.error("Choose a JPG, PNG, or WebP image under 5 MB.");
      return;
    }
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
    const { error: uploadError } = await copichatSupabase.storage.from("copichat-avatars").upload(path, file, { contentType: file.type });
    if (uploadError) { toast.error(uploadError.message); return; }
    const { data, error } = await copichatSupabase.from("copichat_profiles").update({ avatar_path: path }).eq("user_id", user.id).select("user_id,nickname,chat_number,avatar_path").single();
    if (error) { toast.error(error.message); return; }
    setProfile(data as ChatProfile);
    toast.success("Profile photo updated.");
  }

  function avatarUrl(path: string | null | undefined) {
    if (!path) return null;
    if (path.startsWith("/") || /^https?:\/\//i.test(path)) return path;
    return copichatSupabase.storage.from("copichat-avatars").getPublicUrl(path).data.publicUrl;
  }

  async function installApp() {
    if (!installPrompt) {
      setInstallMessage("Use your browser menu to install CopiChat. On iPhone or iPad, tap Share, then Add to Home Screen.");
      return;
    }
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    setInstallMessage(choice.outcome === "accepted" ? "CopiChat is installing." : "Install was cancelled.");
    setInstallPrompt(null);
    setMenuOpen(false);
  }

  async function signOut() {
    await copichatSupabase.auth.signOut();
    queryClient.removeQueries({ queryKey: ["copichat"] });
    navigate({ to: "/chat/login", replace: true });
  }

  async function toggleRecording() {
    if (recording && recorder.current) { recorder.current.stop(); setRecording(false); return; }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      toast.error("Voice notes are not supported in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "audio/webm";
      const mediaRecorder = new MediaRecorder(stream, { mimeType });
      recorder.current = mediaRecorder;
      recordedParts.current = [];
      mediaRecorder.ondataavailable = (event) => { if (event.data.size > 0) recordedParts.current.push(event.data); };
      mediaRecorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(recordedParts.current, { type: mediaRecorder.mimeType || "audio/webm" });
        if (blob.size) void sendMedia(new File([blob], `voice-note-${Date.now()}.webm`, { type: blob.type }), "audio");
      };
      mediaRecorder.start();
      setRecording(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not start microphone.");
    }
  }

  async function deleteChatMessage(messageId: string) {
    if (!window.confirm("Delete this message for everyone? This cannot be undone.")) return;
    const { data: attachmentPath, error } = await copichatSupabase.rpc("copichat_delete_message", { _message: messageId });
    if (error) { toast.error(error.message); return; }
    setMessages((current) => current.filter((message) => message.id !== messageId));
    if (attachmentPath) {
      const { error: storageError } = await copichatSupabase.storage.from("copichat-media").remove([attachmentPath as string]);
      if (storageError) toast.message("Message deleted. Its attachment could not be removed from storage.");
    }
    toast.success("Message deleted for everyone.");
  }

  async function copyChatMessage(message: ChatMessage) {
    const value = message.content || (message.media_type ? `[${message.media_type} attachment]` : "");
    if (!value) { toast.message("There is no text to copy."); return; }
    try {
      await navigator.clipboard.writeText(value);
      toast.success("Message copied.");
    } catch {
      toast.error("Could not copy this message.");
    }
    setOpenMessageMenuId(null);
  }

  async function downloadChatAttachment(message: ChatMessage) {
    if (!message.media_path) {
      toast.error("This attachment is unavailable.");
      return;
    }
    const { data, error } = await copichatSupabase.storage
      .from("copichat-media")
      .download(message.media_path);
    if (error || !data) {
      toast.error(error?.message ?? "Could not download this attachment.");
      return;
    }

    const objectUrl = URL.createObjectURL(data);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = message.media_path.split("/").pop() || `copichat-${message.media_type ?? "file"}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }

  function replyToMessage(message: ChatMessage) {
    setReplyTarget(message);
    setOpenMessageMenuId(null);
    window.setTimeout(() => messageComposer.current?.focus(), 0);
  }

  const { data: supportRows, refetch: refreshSupport } = useQuery({
    queryKey: ["copichat", "support", user?.id, isAdmin],
    enabled: Boolean(user && supportOpen),
    refetchInterval: supportOpen ? 6000 : false,
    queryFn: async () => {
      let query = copichatSupabase.from("support_messages").select("id,user_id,sender,message,created_at").order("created_at", { ascending: true }).limit(300);
      if (!isAdmin) query = query.eq("user_id", user.id);
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as SupportMessage[];
    },
  });

  async function sendSupport(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const targetUser = isAdmin ? supportUserId : user?.id;
    if (!targetUser || !supportDraft.trim()) return;
    const { error } = await copichatSupabase.from("support_messages").insert({ user_id: targetUser, sender: isAdmin ? "admin" : "user", message: supportDraft.trim() });
    if (error) { setSupportError(error.message); return; }
    setSupportDraft("");
    setSupportError("");
    await refreshSupport();
  }

  if (!authChecked || !user) return <div className="grid min-h-screen place-items-center bg-slate-100"><LoaderCircle className="h-7 w-7 animate-spin text-sky-600" /></div>;

  const participantName = (id: string) => id === user.id ? displayName : people.find((person) => person.user_id === id)?.display_name ?? "CopiChat member";
  const participantVerified = (id: string) => id === user.id ? profile?.is_verified : people.find((person) => person.user_id === id)?.is_verified ?? roomMembers.find((member) => member.user_id === id)?.is_verified;
  const supportUsers = Array.from(new Set((supportRows ?? []).map((message) => message.user_id)));
  const visibleSupport = (supportRows ?? []).filter((message) => !isAdmin || message.user_id === supportUserId);

  function SidebarContent() {
    return <>
      <div className="flex items-center justify-between px-5 pb-5 pt-5">
        <button onClick={() => {
          if (!isAdmin) return;
          const now = Date.now();
          logoClicks.current = [...logoClicks.current.filter((time) => now - time < 1800), now];
          if (logoClicks.current.length >= 5) {
            logoClicks.current = [];
            setSidebarOpen(false);
            void navigate({ to: "/chat/admin" });
          }
        }} aria-label={isAdmin ? "CopiChat logo; click five times to open admin" : "CopiChat"} title={isAdmin ? "Click five times to open admin" : undefined} className="flex items-center gap-3 text-left">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-sky-500 text-white"><MessageCircle className="h-5 w-5" /></span><span><span className="block font-bold text-white">CopiChat</span><span className="block text-xs text-slate-400">copitred.site</span></span>
        </button>
        <button onClick={() => setSidebarOpen(false)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 md:hidden" aria-label="Close navigation"><X className="h-5 w-5" /></button>
      </div>
      <button onClick={() => { setNicknameDraft(profile?.nickname ?? displayName); setProfileOpen(true); setSidebarOpen(false); }} className="mx-4 mb-4 flex items-center gap-3 rounded-xl bg-slate-900 px-3 py-3 text-left hover:bg-slate-800"><span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-sky-100 text-sm font-bold text-sky-700">{avatarUrl(profile?.avatar_path) ? <img src={avatarUrl(profile?.avatar_path)!} alt="" className="h-full w-full object-cover" /> : displayName.slice(0, 2).toUpperCase()}</span><span className="min-w-0"><span className="flex items-center gap-1.5 truncate text-sm font-medium text-white">{displayName}<VerifiedBadge verified={profile?.is_verified} /></span><span className="block text-[11px] text-sky-300">{profile?.chat_number ?? "CopiChat profile"}</span></span></button>
      <div className="px-4"><label className="flex h-10 items-center gap-2 rounded-lg bg-slate-900 px-3 text-slate-400"><Search className="h-4 w-4" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a chat" className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-slate-500" /></label></div>
      <div className="mt-6 flex items-center justify-between px-6 text-[11px] font-semibold uppercase tracking-widest text-slate-500"><span>Groups</span>{isAdmin && <button onClick={() => { setChooser("group"); setSidebarOpen(false); }} aria-label="Create group" className="rounded p-1 hover:bg-slate-800 hover:text-white"><Plus className="h-4 w-4" /></button>}</div>
      <div className="mt-2 space-y-1 px-3">
        {groupRooms.map((room) => <button key={room.id} onClick={() => { setActiveRoom(room); setSupportOpen(false); setSidebarOpen(false); }} className={`flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm ${activeRoom?.id === room.id && !supportOpen ? "bg-slate-800 text-white" : "text-slate-400 hover:bg-slate-900 hover:text-white"}`}><Hash className="h-4 w-4 shrink-0" /><span className="truncate">{room.name}</span>{unreadByRoom[room.id] > 0 && <span className="ml-auto min-w-5 rounded-full bg-sky-500 px-1.5 py-0.5 text-center text-[10px] font-bold text-white">{unreadByRoom[room.id] > 99 ? "99+" : unreadByRoom[room.id]}</span>}</button>)}
        {groupRooms.length === 0 && <p className="px-3 py-2 text-xs text-slate-500">No groups yet</p>}
      </div>
      <button onClick={() => void discoverGroups()} className="mx-6 mt-2 text-left text-xs text-sky-300 hover:text-white">Find groups to join</button>
      <div className="mt-6 flex items-center justify-between px-6 text-[11px] font-semibold uppercase tracking-widest text-slate-500"><span>Friends / private chats</span><button onClick={() => { setFriendSearch(""); setChooser("friends"); setSidebarOpen(false); }} aria-label="Find friends" className="rounded p-1 hover:bg-slate-800 hover:text-white"><Plus className="h-4 w-4" /></button></div>
      <div className="mt-2 space-y-1 px-3">
        {directRooms.map((room) => <button key={room.id} onClick={() => { setActiveRoom(room); setSupportOpen(false); setSidebarOpen(false); }} className={`flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm ${activeRoom?.id === room.id && !supportOpen ? "bg-slate-800 text-white" : "text-slate-400 hover:bg-slate-900 hover:text-white"}`}><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-800 text-[10px] font-bold text-sky-300">{(room.label ?? "?").slice(0, 2).toUpperCase()}</span><span className="truncate">{room.label}</span>{unreadByRoom[room.id] > 0 && <span className="ml-auto min-w-5 rounded-full bg-sky-500 px-1.5 py-0.5 text-center text-[10px] font-bold text-white">{unreadByRoom[room.id] > 99 ? "99+" : unreadByRoom[room.id]}</span>}</button>)}
        {directRooms.length === 0 && <p className="px-3 py-2 text-xs text-slate-500">Add friends by their CopiChat number</p>}
      </div>
      <button onClick={() => { setFriendSearch(""); setChooser("friends"); setSidebarOpen(false); }} className="mx-3 mt-2 flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-400 hover:bg-slate-900 hover:text-white"><Users className="h-4 w-4" /> Find friends {friendRequests.filter((request) => request.recipient_id === user.id && request.status === "pending").length > 0 && <span className="ml-auto rounded-full bg-sky-600 px-2 py-0.5 text-[10px] text-white">{friendRequests.filter((request) => request.recipient_id === user.id && request.status === "pending").length}</span>}</button>
      <button onClick={() => { setSupportOpen(true); setActiveRoom(null); setSidebarOpen(false); void refreshSupport(); }} className={`mx-3 mb-4 flex items-center gap-3 rounded-xl px-3 py-3 text-sm ${supportOpen ? "bg-slate-800 text-white" : "text-slate-400 hover:bg-slate-900 hover:text-white"}`}><CircleHelp className="h-4 w-4" /> Support</button>
    </>;
  }

  return (
    <main className="min-h-screen bg-slate-100 p-0 text-slate-900 sm:p-4 lg:p-6">
      <div className="mx-auto flex h-[100dvh] max-w-[1500px] overflow-hidden bg-white shadow-xl sm:h-[calc(100dvh-2rem)] sm:rounded-2xl sm:border sm:border-slate-200 lg:h-[calc(100dvh-3rem)]">
        <aside className="hidden w-72 shrink-0 flex-col bg-slate-950 text-slate-200 md:flex">{SidebarContent()}</aside>
        {sidebarOpen && <div className="fixed inset-0 z-50 md:hidden"><button aria-label="Close navigation" onClick={() => setSidebarOpen(false)} className="absolute inset-0 bg-black/50" /><aside className="relative flex h-full w-[min(20rem,85vw)] flex-col bg-slate-950 text-slate-200">{SidebarContent()}</aside></div>}

        <section className="flex min-w-0 flex-1 flex-col">
          <header className="z-20 flex min-h-[70px] items-center justify-between gap-3 border-b border-slate-100 bg-white px-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5"><button onClick={() => setSidebarOpen(true)} aria-label="Open navigation" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><Menu className="h-5 w-5" /></button><div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sky-50 text-sky-600"><MessageCircle className="h-5 w-5" /></div><div className="min-w-0">{activeRoom && !supportOpen ? <button onClick={() => void openRoomDetails()} className="block max-w-full text-left"><span className="block truncate font-semibold">{activeRoom.kind === "group" ? activeRoom.name : activeRoom.label ?? "Private chat"}</span><span className="block truncate text-xs text-slate-500">{activeRoom.kind === "group" ? `${roomMembers.length || "View"} members · ${onlineUserIds.length} active` : "View profile and chat details"}</span></button> : <><div className="truncate font-semibold">{supportOpen ? "Support" : "CopiChat"}</div><div className="truncate text-xs text-slate-500">{supportOpen ? "Ask the CopiChat support team" : "Choose a group or private chat"}</div></>}</div></div>
            <div className="relative flex shrink-0 items-center gap-2"><span className="hidden text-xs text-slate-500 sm:inline">Hi, {displayName}</span>{activeRoom?.kind === "group" && (isAdmin || ["owner", "admin"].includes(activeRoom.myRole ?? "")) && <button onClick={() => void startAddingGroupMembers()} className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-2 text-xs font-medium text-white hover:bg-sky-700"><Plus className="h-3.5 w-3.5" /> Add member</button>}{activeRoom?.kind === "group" && ["owner", "admin"].includes(activeRoom.myRole ?? "") && <button onClick={() => { setChooser("group-requests"); void loadJoinRequests(activeRoom.id); }} className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-medium hover:bg-slate-50">Join requests</button>}<button onClick={() => { setNicknameDraft(profile?.nickname ?? displayName); setProfileOpen(true); }} aria-label="Edit CopiChat profile" className="grid h-9 w-9 place-items-center overflow-hidden rounded-full bg-sky-100 text-xs font-bold text-sky-700">{avatarUrl(profile?.avatar_path) ? <img src={avatarUrl(profile?.avatar_path)!} alt="" className="h-full w-full object-cover" /> : displayName.slice(0, 2).toUpperCase()}</button><button onClick={() => setMenuOpen((open) => !open)} aria-label="More CopiChat options" className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><MoreHorizontal className="h-5 w-5" /></button>
              {menuOpen && <><button aria-label="Close options" onClick={() => setMenuOpen(false)} className="fixed inset-0 z-30 cursor-default" /><div className="absolute right-0 top-11 z-40 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"><button onClick={() => void installApp()} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm hover:bg-slate-50"><Download className="h-4 w-4 text-slate-500" /> Install CopiChat</button><button onClick={() => notificationsEnabled ? disableNotifications() : void enableNotifications()} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm hover:bg-slate-50"><Bell className="h-4 w-4 text-slate-500" /> {notificationsEnabled ? "Turn sounds & alerts off" : "Enable sounds & alerts"}</button><Link to="/" onClick={() => setMenuOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm hover:bg-slate-50"><ArrowLeft className="h-4 w-4 text-slate-500" /> copitred Trade</Link><button onClick={() => void signOut()} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-rose-600 hover:bg-rose-50"><LogOut className="h-4 w-4" /> Sign out of CopiChat</button></div></>}
            </div>
          </header>
          {installMessage && <div role="status" className="border-b border-sky-100 bg-sky-50 px-5 py-2 text-xs text-sky-900">{installMessage}<button onClick={() => setInstallMessage("")} className="ml-2 font-semibold underline">Dismiss</button></div>}
          {sendError && <div role="alert" className="flex items-center justify-between gap-3 border-b border-rose-100 bg-rose-50 px-4 py-2 text-xs text-rose-700 sm:px-5">CopiChat could not sync: {sendError}<button onClick={() => { setSendError(""); void refreshWorkspace().catch((error) => setSendError(error instanceof Error ? error.message : "Could not reload CopiChat.")); }} className="shrink-0 font-semibold underline">Retry</button></div>}

          {supportOpen ? <section className="flex min-h-0 flex-1 flex-col">
            {isAdmin && <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 sm:px-6"><span className="text-sm font-medium">Requests</span><select value={supportUserId} onChange={(event) => setSupportUserId(event.target.value)} className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm"><option value="">Choose a support request</option>{supportUsers.map((id) => <option key={id} value={id}>{participantName(id)}</option>)}</select></div>}
            <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">{visibleSupport.length === 0 && <div className="grid h-full place-items-center text-center"><div><CircleHelp className="mx-auto h-9 w-9 text-sky-500" /><h2 className="mt-3 font-semibold">How can we help?</h2><p className="mt-1 text-sm text-slate-500">Send a message and our support team will reply here.</p></div></div>}{visibleSupport.map((message) => <article key={message.id} className={`max-w-[85%] rounded-2xl px-4 py-3 ${message.sender === (isAdmin ? "admin" : "user") ? "ml-auto bg-sky-600 text-white" : "bg-slate-100 text-slate-800"}`}><div className="mb-1 text-[11px] font-semibold opacity-70">{message.sender === "admin" ? "CopiChat support" : isAdmin ? participantName(message.user_id) : "You"}</div><div className="whitespace-pre-wrap text-sm leading-6">{message.message}</div><time className="mt-1 block text-right text-[10px] opacity-60">{new Date(message.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</time></article>)}</div>
            {supportError && <p role="alert" className="px-5 pb-2 text-xs text-rose-600">{supportError}</p>}
            <form onSubmit={sendSupport} className="flex items-center gap-2 border-t border-slate-100 p-3 sm:p-4"><input value={supportDraft} onChange={(event) => setSupportDraft(event.target.value)} disabled={isAdmin && !supportUserId} maxLength={2000} placeholder={isAdmin && !supportUserId ? "Choose a request above" : "Write to support…"} className="h-11 min-w-0 flex-1 rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-sky-500" /><button disabled={!supportDraft.trim() || (isAdmin && !supportUserId)} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-sky-600 text-white disabled:opacity-40"><Send className="h-4 w-4" /></button></form>
          </section> : <>
            <div ref={messageList} className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
              {!activeRoom && <div className="grid min-h-full place-items-center px-4 text-center"><div><div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-sky-50 text-sky-600"><MessageCircle className="h-7 w-7" /></div><h2 className="mt-4 text-lg font-semibold">{needsActivation ? "Create your CopiChat account" : `Welcome to CopiChat, ${displayName}`}</h2><p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500">{needsActivation ? "Connect CopiChat to your copitred Trade account by confirming your Trade email and password." : "Choose a group from the menu, start a private chat, or ask an admin to add you to a group."}</p>{needsActivation ? <button onClick={() => navigate({ to: "/chat/login" })} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white">Create with copitred Trade</button> : <><button onClick={() => { setChooser("direct"); }} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white"><Plus className="h-4 w-4" /> Start a private chat</button>{isAdmin && <button onClick={() => setChooser("group")} className="ml-2 mt-4 inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold"><Users className="h-4 w-4" /> Create group</button>}</>}</div></div>}
              {activeRoom && loadingMessages && messages.length === 0 && <div className="grid h-full place-items-center text-sm text-slate-500"><LoaderCircle className="mr-2 inline h-4 w-4 animate-spin" /> Loading messages…</div>}
              {activeRoom && !loadingMessages && messages.length === 0 && <div className="grid h-full place-items-center text-sm text-slate-400">This is the beginning of the conversation.</div>}
              {messages.map((message) => {
                if (message.message_type === "system") return <div key={message.id} className="flex justify-center py-1"><div className="rounded-full bg-slate-100 px-3 py-1.5 text-center text-xs text-slate-500">{message.content}<time className="ml-2 text-[10px] text-slate-400">{new Date(message.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</time></div></div>;
                const own = message.sender_id === user.id;
                const mayDelete = isAdmin || (activeRoom?.kind === "group" && ["owner", "admin"].includes(activeRoom.myRole ?? ""));
                const avatar = avatarForUser(message.sender_id);
                const legacyQuote = !message.reply_to ? message.content.match(/^> ([^\n]+)(?:\n|$)/) : null;
                const quotedText = message.replyTarget?.content || (message.replyTarget?.media_type ? `[${message.replyTarget.media_type} attachment]` : (legacyQuote?.[1] ?? "Original message unavailable"));
                const messageText = legacyQuote ? message.content.slice(legacyQuote[0].length) : message.content;
                return <article key={message.id} className={`flex gap-3 ${own ? "flex-row-reverse" : ""}`}><div className={`grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full text-xs font-bold ${own ? "bg-violet-100 text-violet-700" : "bg-sky-100 text-sky-700"}`}>{avatar ? <img src={avatar} alt={`${participantName(message.sender_id)} profile`} className="h-full w-full object-cover" /> : participantName(message.sender_id).slice(0, 2).toUpperCase()}</div><div className={`max-w-[85%] min-w-0 ${own ? "text-right" : ""}`}><div className={`mb-1 flex items-center gap-2 text-left ${own ? "justify-end" : ""}`}><span className="inline-flex items-center gap-1.5 text-sm font-semibold">{own ? "You" : participantName(message.sender_id)}<VerifiedBadge verified={participantVerified(message.sender_id)} /></span><time className="text-[10px] text-slate-400">{new Date(message.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</time><div className="relative ml-auto"><button onClick={() => setOpenMessageMenuId((id) => id === message.id ? null : message.id)} title="Message options" aria-label="Message options" className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"><MoreHorizontal className="h-4 w-4" /></button>{openMessageMenuId === message.id && <><button aria-label="Close message options" onClick={() => setOpenMessageMenuId(null)} className="fixed inset-0 z-20 cursor-default" /><div className="absolute right-0 top-8 z-30 min-w-44 rounded-xl border border-slate-200 bg-white p-1.5 text-left shadow-xl"><button onClick={() => replyToMessage(message)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-slate-50"><Reply className="h-4 w-4" /> Reply</button><button onClick={() => void copyChatMessage(message)} className="flex w-full items-center rounded-lg px-3 py-2 text-sm hover:bg-slate-50">Copy message</button>{mayDelete && <button onClick={() => { setOpenMessageMenuId(null); void deleteChatMessage(message.id); }} className="flex w-full items-center rounded-lg px-3 py-2 text-sm text-rose-600 hover:bg-rose-50">Delete for everyone</button>}</div></>}</div></div>{(message.reply_to || legacyQuote) && <div className={`mb-1 inline-block max-w-full rounded-xl border-l-4 border-amber-500 bg-amber-50 px-3 py-2 text-left text-xs text-slate-700 ${own ? "mr-1" : "ml-1"}`}><div className="mb-1 flex items-center gap-1 font-semibold text-amber-800"><Reply className="h-3.5 w-3.5" />{message.replyTarget ? `Replying to ${participantName(message.replyTarget.sender_id)}` : "Quoted message"}</div><p className="whitespace-pre-wrap break-words">{quotedText}</p></div>}<div className={`inline-block rounded-2xl px-4 py-2.5 text-left text-sm leading-6 ${own ? "bg-sky-600 text-white" : "bg-slate-100 text-slate-700"}`}>{messageText && <p className="whitespace-pre-wrap break-words">{messageText}</p>}{message.mediaUrl && message.media_type === "image" && <div className="mt-1"><a href={message.mediaUrl} target="_blank" rel="noreferrer"><img src={message.mediaUrl} alt="Image attachment" className="max-h-72 max-w-full rounded-lg object-contain" /></a><button type="button" onClick={() => void downloadChatAttachment(message)} className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-white/90 px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-white"><Download className="h-3.5 w-3.5" /> Download image</button></div>}{message.mediaUrl && message.media_type === "audio" && <div className="flex flex-col items-start gap-2"><audio controls src={message.mediaUrl} className="max-w-full" /><button type="button" onClick={() => void downloadChatAttachment(message)} className="inline-flex items-center gap-1.5 rounded-lg bg-white/90 px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-white"><Download className="h-3.5 w-3.5" /> Download audio</button></div>}{message.media_path && !message.mediaUrl && <span className="text-xs opacity-75">Attachment is unavailable</span>}</div></div></article>;
              })}
            </div>
            {activeRoom && <form onSubmit={sendText} className="relative border-t border-slate-100 p-3 sm:px-5 sm:py-4">{replyTarget && <div className="mb-2 flex items-center gap-3 rounded-xl border-l-4 border-amber-500 bg-amber-50 px-3 py-2"><Reply className="h-4 w-4 shrink-0 text-amber-700" /><div className="min-w-0 flex-1"><div className="text-[11px] font-semibold text-amber-800">Replying to {participantName(replyTarget.sender_id)}</div><div className="truncate text-xs text-slate-600">{replyTarget.content || (replyTarget.media_type ? `[${replyTarget.media_type} attachment]` : "Message")}</div></div><button type="button" onClick={() => setReplyTarget(null)} aria-label="Cancel reply" className="rounded-lg p-1 text-slate-500 hover:bg-amber-100"><X className="h-4 w-4" /></button></div>}<div className="flex items-end gap-1.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm sm:gap-2 sm:p-2.5"><input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void sendMedia(file, "image"); event.target.value = ""; }} /><button type="button" onClick={() => fileInput.current?.click()} disabled={sending} aria-label="Add image" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"><ImagePlus className="h-5 w-5" /></button><div className="relative"><button type="button" onClick={() => setEmojiOpen((open) => !open)} aria-label="Choose emoji" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"><Smile className="h-5 w-5" /></button>{emojiOpen && <div className="absolute bottom-12 left-0 z-20 grid w-52 grid-cols-6 gap-1 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">{emojis.map((emoji) => <button key={emoji} type="button" onClick={() => { setDraft((current) => `${current}${emoji}`); setEmojiOpen(false); }} className="rounded p-1 text-xl hover:bg-slate-100">{emoji}</button>)}</div>}</div><textarea ref={messageComposer} rows={1} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} maxLength={4000} placeholder={`Message ${activeRoom.kind === "group" ? `#${activeRoom.name}` : activeRoom.label ?? "private chat"}`} className="max-h-28 min-h-9 min-w-0 flex-1 resize-y bg-transparent px-1 py-2 text-sm outline-none placeholder:text-slate-400" /><button type="button" onClick={() => void toggleRecording()} disabled={sending} aria-label={recording ? "Stop recording voice note" : "Record voice note"} className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${recording ? "animate-pulse bg-rose-50 text-rose-600" : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"}`}><AudioLines className="h-5 w-5" /></button><button type="submit" disabled={!draft.trim() || sending} aria-label="Send message" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sky-600 text-white disabled:opacity-40">{sending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}</button></div><div className="mt-1.5 px-2 text-[10px] text-slate-400">Enter to send · Shift + Enter for a new line</div></form>}
          </>}
        </section>
      </div>

      {chooser && <div className="fixed inset-0 z-[60] grid place-items-center bg-black/40 p-4"><section className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl sm:p-6"><div className="flex items-start justify-between"><div><h2 className="text-lg font-bold">{chooser === "group" ? "Create a group" : chooser === "direct" ? "Start a private chat" : chooser === "friends" ? "Friends and friend requests" : chooser === "discover-groups" ? "Find a group" : chooser === "add-members" ? "Add members" : "Group join requests"}</h2><p className="mt-1 text-sm text-slate-500">{chooser === "group" ? "Choose a name and add CopiChat members." : chooser === "direct" ? "Choose a CopiChat friend for a one-to-one chat." : chooser === "friends" ? "Search by nickname or unique CopiChat number." : chooser === "discover-groups" ? "Ask to join a group. Its admins will review your request." : chooser === "add-members" ? `Choose people to add to ${activeRoom?.name ?? "this group"}.` : `Requests for ${activeRoom?.name ?? "this group"}.`}</p></div><button onClick={() => setChooser(null)} aria-label="Close" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button></div>
        {chooser === "friends" && <div className="mt-4"><label className="flex h-11 items-center gap-2 rounded-xl border border-slate-200 px-3"><Search className="h-4 w-4 text-slate-400" /><input value={friendSearch} onChange={(event) => setFriendSearch(event.target.value)} placeholder="Nickname or CP number" className="min-w-0 flex-1 text-sm outline-none" /></label><div className="mt-4 max-h-52 space-y-1 overflow-y-auto">{friendResults.filter((person) => !person.is_bot).map((person) => { const outgoing = friendRequests.some((request) => request.sender_id === user.id && request.recipient_id === person.user_id && request.status === "pending"); return <div key={person.user_id} className="flex items-center gap-3 rounded-xl px-2 py-2.5"><span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-sky-100 text-sm font-bold text-sky-700">{avatarUrl(person.avatar_path) ? <img src={avatarUrl(person.avatar_path)!} alt="" className="h-full w-full object-cover" /> : person.display_name.slice(0, 2).toUpperCase()}</span><span className="min-w-0 flex-1"><span className="inline-flex max-w-full items-center gap-1.5 truncate text-sm font-medium">{person.display_name}<VerifiedBadge verified={person.is_verified} /></span><span className="block text-xs text-slate-500">{person.chat_number}</span></span>{person.is_friend ? <button onClick={() => void openDirect(person)} className="rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white">Message</button> : <button disabled={outgoing} onClick={() => void sendFriendRequest(person)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold disabled:text-slate-400">{outgoing ? "Requested" : "Add friend"}</button>}</div>; })}{friendResults.every((person) => person.is_bot) && <p className="py-5 text-center text-sm text-slate-500">No CopiChat users match that search.</p>}</div><h3 className="mb-2 mt-5 text-sm font-semibold">Incoming requests</h3><div className="max-h-40 space-y-2 overflow-y-auto">{friendRequests.filter((request) => request.recipient_id === user.id && request.status === "pending").map((request) => <div key={request.id} className="flex items-center gap-2 rounded-xl bg-slate-50 p-3"><span className="min-w-0 flex-1 text-sm"><b>{request.sender_nickname}</b><span className="ml-2 text-xs text-slate-500">{request.sender_number}</span></span><button onClick={() => void reviewFriendRequest(request, true)} className="rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white">Accept</button><button onClick={() => void reviewFriendRequest(request, false)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold">Decline</button></div>)}{friendRequests.filter((request) => request.recipient_id === user.id && request.status === "pending").length === 0 && <p className="text-xs text-slate-500">No incoming requests.</p>}</div></div>}
        {chooser === "direct" && <div className="mt-5 max-h-[55vh] space-y-1 overflow-y-auto">{people.filter((person) => person.is_friend).map((person) => <button key={person.user_id} onClick={() => void openDirect(person)} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left hover:bg-slate-50"><span className="grid h-10 w-10 place-items-center rounded-full bg-sky-100 text-sm font-semibold text-sky-700">{person.display_name.slice(0, 2).toUpperCase()}</span><span className="min-w-0 flex-1"><span className="flex items-center gap-2"><span className="inline-flex items-center gap-1.5 truncate text-sm font-medium">{person.display_name}<VerifiedBadge verified={person.is_verified} /></span>{person.is_bot && <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[9px] font-semibold uppercase text-sky-800">Bot</span>}</span><span className="text-xs text-slate-500">{person.chat_number}</span></span><MessageCircle className="h-4 w-4 text-slate-400" /></button>)}{people.filter((person) => person.is_friend).length === 0 && <p className="py-8 text-center text-sm text-slate-500">Add friends by their unique CopiChat number to start a private chat.</p>}<button onClick={() => setChooser("friends")} className="mt-2 w-full rounded-xl border border-slate-200 py-3 text-sm font-semibold">Find friends</button></div>}
        {chooser === "discover-groups" && <div className="mt-5"><label className="flex h-11 items-center gap-2 rounded-xl border border-slate-200 px-3"><Search className="h-4 w-4 text-slate-400" /><input value={search} onChange={(event) => { setSearch(event.target.value); }} placeholder="Search groups" className="min-w-0 flex-1 text-sm outline-none" /><button type="button" onClick={() => void discoverGroups()} className="text-xs font-semibold text-sky-700">Search</button></label><div className="mt-3 max-h-[50vh] space-y-2 overflow-y-auto">{publicGroups.map((group) => <div key={group.room_id} className="flex items-center gap-3 rounded-xl border border-slate-100 p-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 text-slate-600"><Hash className="h-5 w-5" /></div><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{group.room_name}</span><span className="text-xs text-slate-500">{group.member_count} members</span></span><button disabled={group.requested} onClick={() => void requestGroupJoin(group)} className="rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white disabled:bg-slate-200 disabled:text-slate-500">{group.requested ? "Requested" : "Request to join"}</button></div>)}{publicGroups.length === 0 && <p className="py-6 text-center text-sm text-slate-500">No groups found.</p>}</div></div>}
        {chooser === "group-requests" && <div className="mt-5 max-h-[55vh] space-y-2 overflow-y-auto">{groupJoinRequests.map((request) => <div key={request.id} className="flex items-center gap-3 rounded-xl border border-slate-100 p-3"><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{request.nickname}</span><span className="text-xs text-slate-500">{request.chat_number} · wants to join {request.room_name}</span></span><button onClick={() => void reviewGroupJoin(request, true)} className="rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white">Accept</button><button onClick={() => void reviewGroupJoin(request, false)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold">Decline</button></div>)}{groupJoinRequests.length === 0 && <p className="py-8 text-center text-sm text-slate-500">No pending join requests.</p>}</div>}
        {chooser === "add-members" && <form onSubmit={addGroupMembers} className="mt-5"><label className="flex h-11 items-center gap-2 rounded-xl border border-slate-200 px-3"><Search className="h-4 w-4 text-slate-400" /><input autoFocus value={addMemberQuery} onChange={(event) => setAddMemberQuery(event.target.value)} placeholder="Search nickname or CopiChat number" className="min-w-0 flex-1 text-sm outline-none" /></label><div className="mt-3 max-h-[45vh] space-y-1 overflow-y-auto rounded-xl border border-slate-100 p-2">{addMemberResults.map((person) => <label key={person.user_id} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-slate-50"><input type="checkbox" checked={selectedMembers.includes(person.user_id)} onChange={(event) => setSelectedMembers((current) => event.target.checked ? [...current, person.user_id] : current.filter((id) => id !== person.user_id))} className="accent-sky-600" /><span className="min-w-0 flex-1"><span className="flex items-center gap-2"><span className="inline-flex items-center gap-1.5 truncate text-sm font-medium">{person.display_name}<VerifiedBadge verified={person.is_verified} /></span>{person.is_bot && <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[9px] font-semibold uppercase text-sky-800">Bot</span>}</span><span className="text-xs text-slate-500">{person.chat_number}</span></span></label>)}{addMemberResults.length === 0 && <p className="py-6 text-center text-sm text-slate-500">No eligible CopiChat users found.</p>}</div><button disabled={selectedMembers.length === 0} className="mt-4 h-11 w-full rounded-xl bg-sky-600 font-semibold text-white disabled:opacity-50">Add {selectedMembers.length || "selected"} member{selectedMembers.length === 1 ? "" : "s"}</button></form>}{chooser === "group" && <form onSubmit={createGroup} className="mt-5"><label className="text-sm font-medium">Group name<input autoFocus value={groupName} onChange={(event) => setGroupName(event.target.value)} required minLength={2} maxLength={60} placeholder="e.g. Support team" className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-sky-500" /></label><div className="mb-2 mt-5 text-sm font-medium">Add friends <span className="font-normal text-slate-400">(optional)</span></div><div className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-slate-100 p-2">{people.filter((person) => person.is_friend).map((person) => <label key={person.user_id} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-slate-50"><input type="checkbox" checked={selectedMembers.includes(person.user_id)} onChange={(event) => setSelectedMembers((current) => event.target.checked ? [...current, person.user_id] : current.filter((id) => id !== person.user_id))} className="accent-sky-600" /><span className="inline-flex min-w-0 flex-1 items-center gap-1.5 text-sm">{person.display_name}<VerifiedBadge verified={person.is_verified} /></span><span className="text-xs text-slate-500">{person.chat_number}</span></label>)}</div><button className="mt-5 h-11 w-full rounded-xl bg-sky-600 font-semibold text-white hover:bg-sky-700">Create group</button></form>}</section></div>}

      {roomDetailsOpen && activeRoom && <div className="fixed inset-0 z-[60] grid place-items-center bg-black/40 p-4"><section className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl"><header className="flex items-start justify-between border-b border-slate-100 p-5"><div><div className="flex items-center gap-2"><span className="grid h-9 w-9 place-items-center rounded-xl bg-sky-50 text-sky-600">{activeRoom.kind === "group" ? <Users className="h-5 w-5" /> : <MessageCircle className="h-5 w-5" />}</span><div><h2 className="font-bold">{activeRoom.kind === "group" ? activeRoom.name : activeRoom.label}</h2><p className="text-xs text-slate-500">{activeRoom.kind === "group" ? "Group details" : "Private chat profile"}</p></div></div></div><button onClick={() => setRoomDetailsOpen(false)} aria-label="Close details" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button></header><div className="max-h-[65vh] overflow-y-auto p-5">{activeRoom.kind === "group" ? <><div className="mb-4 grid grid-cols-2 gap-3"><div className="rounded-xl bg-slate-50 p-3"><div className="text-xs text-slate-500">Members</div><div className="mt-1 text-xl font-bold">{roomMembers.length}</div></div><div className="rounded-xl bg-slate-50 p-3"><div className="text-xs text-slate-500">Active now</div><div className="mt-1 text-xl font-bold">{onlineUserIds.length}</div></div></div><div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-semibold">People in this group</h3>{(isAdmin || ["owner", "admin"].includes(activeRoom.myRole ?? "")) && <button onClick={startAddingGroupMembers} className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-700"><Plus className="h-4 w-4" /> Add members</button>}</div><div className="space-y-1">{roomMembers.map((member) => { const online = onlineUserIds.includes(member.user_id); return <div key={member.user_id} className="flex items-center gap-3 rounded-xl px-2 py-2.5"><span className="grid h-10 w-10 place-items-center overflow-hidden rounded-full bg-sky-100 text-sm font-bold text-sky-700">{avatarUrl(member.avatar_path) ? <img src={avatarUrl(member.avatar_path)!} alt="" className="h-full w-full object-cover" /> : member.nickname.slice(0, 2).toUpperCase()}</span><span className="min-w-0 flex-1"><span className="flex items-center gap-2"><span className="truncate text-sm font-medium">{member.user_id === user.id ? `${member.nickname} (you)` : member.nickname}</span><VerifiedBadge verified={member.is_verified} />{online && <span className="h-2 w-2 rounded-full bg-emerald-500" />}</span><span className="block text-xs text-slate-500">{member.chat_number} · {online ? "Active now" : "Offline"}</span></span>{["owner", "admin"].includes(member.member_role) && <span className="rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700">{member.member_role === "owner" ? "Owner / admin" : "Admin"}</span>}</div>; })}{roomMembers.length === 0 && <p className="py-6 text-center text-sm text-slate-500">Loading member details…</p>}</div></> : roomMembers.filter((member) => member.user_id !== user.id).map((member) => { const online = onlineUserIds.includes(member.user_id); return <div key={member.user_id} className="py-3 text-center"><span className="mx-auto grid h-24 w-24 place-items-center overflow-hidden rounded-full bg-sky-100 text-2xl font-bold text-sky-700">{avatarUrl(member.avatar_path) ? <img src={avatarUrl(member.avatar_path)!} alt="" className="h-full w-full object-cover" /> : member.nickname.slice(0, 2).toUpperCase()}</span><h3 className="mt-4 inline-flex items-center justify-center gap-1.5 text-xl font-bold">{member.nickname}<VerifiedBadge verified={member.is_verified} /></h3><p className="mt-1 font-mono text-sm text-slate-500">{member.chat_number}</p><p className="mt-2 inline-flex items-center gap-2 text-sm text-slate-500"><span className={`h-2 w-2 rounded-full ${online ? "bg-emerald-500" : "bg-slate-300"}`} />{online ? "Active now" : "Offline"}</p><p className="mt-5 text-xs text-slate-400">CopiChat member</p></div>; })}{activeRoom.kind === "direct" && roomMembers.filter((member) => member.user_id !== user.id).length === 0 && <p className="py-8 text-center text-sm text-slate-500">Loading profile…</p>}</div></section></div>}

      {profileOpen && <div className="fixed inset-0 z-[60] grid place-items-center bg-black/40 p-4"><section className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl sm:p-6"><div className="flex items-start justify-between"><div><h2 className="text-lg font-bold">Your CopiChat profile</h2><p className="mt-1 text-sm text-slate-500">Share your unique number so friends can find you.</p></div><button onClick={() => setProfileOpen(false)} aria-label="Close profile" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button></div><div className="mt-5 flex items-center gap-4"><span className="grid h-16 w-16 place-items-center overflow-hidden rounded-full bg-sky-100 text-lg font-bold text-sky-700">{avatarUrl(profile?.avatar_path) ? <img src={avatarUrl(profile?.avatar_path)!} alt="CopiChat profile" className="h-full w-full object-cover" /> : displayName.slice(0, 2).toUpperCase()}</span><div><div className="font-semibold">{displayName}</div><div className="text-sm text-slate-500">{profile?.chat_number ?? "Creating your number…"}</div><label className="mt-2 inline-block cursor-pointer text-xs font-semibold text-sky-700">Change photo<input key={avatarInputKey} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadAvatar(file); setAvatarInputKey((key) => key + 1); }} /></label></div></div><form onSubmit={saveProfile} className="mt-5 space-y-3"><label className="block text-sm font-medium">Nickname<input value={nicknameDraft} onChange={(event) => setNicknameDraft(event.target.value)} minLength={2} maxLength={30} required className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3 outline-none focus:border-sky-500" /></label><label className="block text-sm font-medium">Unique friend number<input readOnly value={profile?.chat_number ?? ""} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono outline-none" /></label><button disabled={profileSaving} className="h-11 w-full rounded-xl bg-sky-600 font-semibold text-white disabled:opacity-60">{profileSaving ? "Saving…" : "Save profile"}</button></form></section></div>}
    </main>
  );
}
