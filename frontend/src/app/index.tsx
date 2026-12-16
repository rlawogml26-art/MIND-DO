import { ErrorCode, type LoginResponse } from "@mind-do/shared";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, View } from "react-native";
import {
  initialWindowMetrics,
  SafeAreaProvider,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import {
  router,
  useLocalSearchParams,
  useNavigationContainerRef,
  useRootNavigationState,
} from "expo-router";
import HomeScreen from "../components/HomeScreen";
import MyPageScreen from "../components/MyPageScreen";
import StoreScreen from "../components/StoreScreen";
import LoginScreen from "../components/LoginScreen";
import GroupScreen, {
  kstDate,
  type DemoGroup,
} from "../components/GroupScreen";
import { ApiError, getMe, getMyGroups, logout } from "../lib/api";
import { clearArchiveTextCache } from "../lib/archive-texts";
import { clearDisplayPhotoCache } from "../lib/display-photos";
import {
  clearStickerCatalog,
  loadStickerCatalog,
} from "../lib/sticker-catalog";
import { clearStickerImageCache } from "../lib/sticker-images";

type RootScreen = "home" | "group" | "my" | "store";
export default function App() {
  return (
    <SafeAreaProvider
      initialMetrics={initialWindowMetrics}
      style={styles.provider}
    >
      <AppContent />
    </SafeAreaProvider>
  );
}

function AppContent() {
  const { bottom, top } = useSafeAreaInsets();
  // 로그인한 사용자. 로그인 토큰은 쿠키에 있고 앱은 읽지 않는다 (AGENTS.md "보안")
  const [user, setUser] = useState<LoginResponse | null>(null);
  // 앱을 다시 켜도 로그인 쿠키(리프레시 30일)는 기기에 남아 있다. 시작할 때 서버에 내 정보를 물어
  // 쿠키가 살아 있으면 로그인 화면 없이 바로 들어간다. 액세스 토큰이 만료됐으면 공통 서버 호출 코드가 갱신한다
  const [sessionChecked, setSessionChecked] = useState(false);
  useEffect(() => {
    let active = true;
    void getMe()
      .then(({ userId, name }) => {
        if (active) setUser({ userId, name });
      })
      // 쿠키가 없거나 만료됐거나 서버에 닿지 않으면 로그인 화면으로 간다
      .catch(() => {})
      .finally(() => {
        if (active) setSessionChecked(true);
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!user) return;
    // 스토어 진입 전 목록을 준비한다. 실패하면 스토어에서 다시 시도한다.
    void loadStickerCatalog().catch(() => {});
  }, [user]);

  const [groups, setGroups] = useState<DemoGroup[]>([]);
  const [screen, setScreen] = useState<RootScreen>("home");
  const [hasVisitedMyPage, setHasVisitedMyPage] = useState(false);
  // 초대 링크로 앱이 열리면 +native-intent가 ?invite={토큰}을 붙여 준다.
  // 로그인 전이면 토큰을 들고 있다가, 로그인한 뒤 그룹 화면에서 참여 화면을 연다
  const { invite } = useLocalSearchParams<{ invite?: string }>();
  const [pendingInvite, setPendingInvite] = useState<string | null>(null);
  // 앱이 꺼진 상태에서 링크로 켜지면 이 시점엔 내비게이션이 준비 전이라 router.setParams가 에러를 던져 앱이 죽는다.
  // 준비된 뒤(내비게이션 상태가 생겨 다시 실행될 때) 주소에서 토큰을 지운다
  const navigationRef = useNavigationContainerRef();
  const navigationState = useRootNavigationState();
  useEffect(() => {
    if (!invite) return;
    setPendingInvite(invite);
    if (navigationRef.isReady()) router.setParams({ invite: undefined });
  }, [invite, navigationRef, navigationState]);
  useEffect(() => {
    if (user && pendingInvite) {
      setHomeTicket(null);
      setScreen("group");
    }
  }, [user, pendingInvite]);
  const [homeTicket, setHomeTicket] = useState<{
    groupId: string;
    date: string;
    sharedTicketId: number | null;
  } | null>(null);
  const [issuedTickets, setIssuedTickets] = useState<{ date: string }>();
  const groupListRequestVersion = useRef(0);
  const handleGroupLeft = (groupId: string) => {
    groupListRequestVersion.current += 1;
    setGroups((previous) => previous.filter((group) => group.id !== groupId));
  };

  useEffect(() => {
    if (!user || (screen !== "home" && (screen !== "group" || homeTicket)))
      return;
    const version = ++groupListRequestVersion.current;
    void getMyGroups()
      .then(({ groups: serverGroups }) => {
        if (version !== groupListRequestVersion.current) return;
        const summaries = serverGroups.map((group) => ({
          id: String(group.groupId),
          name: group.name,
          isDefault: group.isDefault,
          members: group.memberCount,
          maxMembers: group.maxMembers,
          createdAt: kstDate(group.createdAt),
          tickets: [],
        }));
        setGroups(summaries);
      })
      .catch((error: unknown) => {
        if (version !== groupListRequestVersion.current) return;
        if (
          error instanceof ApiError &&
          (error.code === ErrorCode.UNAUTHORIZED ||
            error.code === ErrorCode.ACCESS_TOKEN_EXPIRED)
        ) {
          setScreen("home");
          setGroups([]);
          setHomeTicket(null);
          setIssuedTickets(undefined);
          clearArchiveTextCache();
          clearStickerCatalog();
          clearStickerImageCache();
          setHasVisitedMyPage(false);
          setUser(null);
          Alert.alert("로그인 만료", "다시 로그인해 주세요.");
          return;
        }
        Alert.alert("그룹 불러오기 오류", "그룹 목록을 불러오지 못했어요.");
      });
    return () => {
      groupListRequestVersion.current += 1;
    };
  }, [user, screen, homeTicket]);

  // 서버가 쿠키를 지운 뒤에 로그인 화면으로 보낸다. 먼저 보내면 그 사이 앱을 다시 켰을 때
  // 남아 있는 쿠키로 다시 로그인된다. 서버 응답이 실패해도 로그인 화면으로는 보낸다
  const handleLogout = () => {
    clearDisplayPhotoCache();
    clearArchiveTextCache();
    clearStickerCatalog();
    clearStickerImageCache();
    void logout()
      .catch(() => {})
      .finally(() => {
        setScreen("home");
        setGroups([]);
        setHomeTicket(null);
        setIssuedTickets(undefined);
        setHasVisitedMyPage(false);
        setUser(null);
      });
  };

  const openGroups = () => {
    setHomeTicket(null);
    setScreen("group");
  };

  if (!sessionChecked) {
    // 확인하는 동안 로그인 화면이 잠깐 보였다 사라지지 않게 한다
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#FFFFFF",
        }}
      >
        <ActivityIndicator
          accessibilityLabel="로그인 상태를 확인하는 중이에요."
          color="#174BE8"
        />
      </View>
    );
  }

  if (!user) {
    return <LoginScreen onLoggedIn={setUser} />;
  }

  const openStore = () => setScreen("store");
  const openMy = () => {
    setHasVisitedMyPage(true);
    setScreen("my");
  };

  const homeOpen = screen === "home";
  const groupOpen = screen === "group";
  const groupOpenedFromHome = groupOpen && homeTicket !== null;
  return (
    // 하단 탭과 절대 위치 버튼도 시스템 내비게이션 위에 오도록 화면 전체의 높이를 줄인다.
    <View style={[styles.screen, { marginBottom: bottom }]}>
      <View style={[styles.screen, { paddingTop: top }]}>
        <View
          style={
            !homeOpen && !groupOpenedFromHome ? styles.hidden : styles.screen
          }
          pointerEvents={homeOpen ? "auto" : "none"}
          importantForAccessibility={homeOpen ? "auto" : "no-hide-descendants"}
          accessibilityElementsHidden={!homeOpen}
        >
          <HomeScreen
            key={user.userId}
            isActive={homeOpen}
            issuedTickets={issuedTickets}
            groups={groups}
            currentUserId={user.userId}
            onOpenGroupSlot={(groupId, date, sharedTicketId) => {
              setHomeTicket({ groupId, date, sharedTicketId });
              setScreen("group");
            }}
            onOpenStore={openStore}
            onOpenMy={openMy}
            onOpenGroup={openGroups}
            onLogout={handleLogout}
          />
        </View>
        {screen === "store" && (
          <StoreScreen
            onOpenHome={() => setScreen("home")}
            onOpenGroup={openGroups}
            onOpenMy={openMy}
          />
        )}
        {hasVisitedMyPage && (
          <View
            style={screen === "my" ? styles.screen : styles.hidden}
            pointerEvents={screen === "my" ? "auto" : "none"}
            importantForAccessibility={
              screen === "my" ? "auto" : "no-hide-descendants"
            }
            accessibilityElementsHidden={screen !== "my"}
          >
            <MyPageScreen
              isActive={screen === "my"}
              onOpenStore={openStore}
              onOpenHome={() => setScreen("home")}
              onOpenGroup={openGroups}
              onLogout={handleLogout}
            />
          </View>
        )}
        {groupOpen && (
          <View
            style={
              groupOpenedFromHome ? [styles.groupLayer, { top }] : styles.screen
            }
          >
            <GroupScreen
              onOpenGroups={openGroups}
              onOpenTodaysTickets={(date) => {
                setIssuedTickets({ date });
                setHomeTicket(null);
                setScreen("home");
              }}
              onOpenStore={openStore}
              onOpenHome={() => {
                setHomeTicket(null);
                setScreen("home");
              }}
              onOpenMy={openMy}
              groups={groups}
              onGroupsChange={setGroups}
              onGroupLeft={handleGroupLeft}
              currentUserId={user.userId}
              homeTicket={homeTicket}
              inviteToken={pendingInvite}
              onInviteHandled={() => setPendingInvite(null)}
            />
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  provider: { backgroundColor: "#FFFFFF" },
  screen: { flex: 1 },
  hidden: { display: "none" },
  groupLayer: { ...StyleSheet.absoluteFill, backgroundColor: "#FFFFFF" },
});
