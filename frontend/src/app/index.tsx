import { ErrorCode, type LoginResponse } from "@mind-do/shared";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import HomeScreen from "../components/HomeScreen";
import MyPageScreen, { type Profile } from "../components/MyPageScreen";
import StoreScreen from "../components/StoreScreen";
import LoginScreen from "../components/LoginScreen";
import GroupScreen, {
  kstDate,
  type DemoGroup,
} from "../components/GroupScreen";
import { ApiError, getMe, getMyGroups, logout } from "../lib/api";
import { clearDisplayPhotoCache } from "../lib/display-photos";

type RootScreen = "home" | "group" | "my" | "store";
export default function App() {
  return (
    <SafeAreaProvider>
      <AppContent />
    </SafeAreaProvider>
  );
}

function AppContent() {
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
  const [groups, setGroups] = useState<DemoGroup[]>([]);
  const [screen, setScreen] = useState<RootScreen>("home");
  const [homeTicket, setHomeTicket] = useState<{
    groupId: string;
    date: string;
    sharedTicketId: number | null;
  } | null>(null);
  const [homeReturnDate, setHomeReturnDate] = useState<string>();
  const [showIssuedTickets, setShowIssuedTickets] = useState(false);
  const [homeVisit, setHomeVisit] = useState(0);
  useEffect(() => {
    if (screen === "home" && showIssuedTickets) setShowIssuedTickets(false);
  }, [screen, showIssuedTickets]);
  const [profile, setProfile] = useState<Profile>({
    nickname: "닉네임 입력",
    introduction: "나를 소개해보세요.",
    username: "my.memory",
    photoUri: null,
  });

  useEffect(() => {
    if (!user || (screen !== "home" && (screen !== "group" || homeTicket)))
      return;
    let active = true;
    void getMyGroups()
      .then(({ groups: serverGroups }) => {
        if (!active) return;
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
        if (!active) return;
        setGroups([]);
        if (
          error instanceof ApiError &&
          (error.code === ErrorCode.UNAUTHORIZED ||
            error.code === ErrorCode.ACCESS_TOKEN_EXPIRED)
        ) {
          setScreen("home");
          setUser(null);
          Alert.alert("로그인 만료", "다시 로그인해 주세요.");
          return;
        }
        Alert.alert("그룹 불러오기 오류", "그룹 목록을 불러오지 못했어요.");
      });
    return () => {
      active = false;
    };
  }, [user, screen, homeTicket]);

  // 서버가 쿠키를 지운 뒤에 로그인 화면으로 보낸다. 먼저 보내면 그 사이 앱을 다시 켰을 때
  // 남아 있는 쿠키로 다시 로그인된다. 서버 응답이 실패해도 로그인 화면으로는 보낸다
  const handleLogout = () => {
    clearDisplayPhotoCache();
    void logout()
      .catch(() => {})
      .finally(() => {
        setScreen("home");
        setGroups([]);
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

  if (screen === "store") {
    return (
      <StoreScreen
        onOpenHome={() => setScreen("home")}
        onOpenGroup={openGroups}
        onOpenMy={() => setScreen("my")}
      />
    );
  }
  if (screen === "my") {
    return (
      <MyPageScreen
        onOpenStore={openStore}
        onOpenHome={() => setScreen("home")}
        onOpenGroup={openGroups}
        savedProfile={profile}
        onSaveProfile={setProfile}
        onLogout={handleLogout}
      />
    );
  }
  const groupOpen = screen === "group";
  const groupOpenedFromHome = groupOpen && homeTicket !== null;
  return (
    <View style={styles.screen}>
      {(!groupOpen || groupOpenedFromHome) && (
        <View
          style={styles.screen}
          pointerEvents={groupOpenedFromHome ? "none" : "auto"}
          importantForAccessibility={
            groupOpenedFromHome ? "no-hide-descendants" : "auto"
          }
          accessibilityElementsHidden={groupOpenedFromHome}
        >
          <HomeScreen
            key={homeVisit}
            initialShowAllTickets={showIssuedTickets}
            groups={groups}
            currentUserId={user.userId}
            initialDate={homeReturnDate}
            onOpenGroupSlot={(groupId, date, sharedTicketId) => {
              setHomeReturnDate(date);
              setHomeTicket({ groupId, date, sharedTicketId });
              setScreen("group");
            }}
            onOpenStore={openStore}
            onOpenMy={() => setScreen("my")}
            onOpenGroup={openGroups}
            onLogout={handleLogout}
          />
        </View>
      )}
      {groupOpen && (
        <View style={styles.groupLayer}>
          <GroupScreen
            onOpenTodaysTickets={(date) => {
              setHomeReturnDate(date);
              setShowIssuedTickets(true);
              setHomeVisit((visit) => visit + 1);
              setHomeTicket(null);
              setScreen("home");
            }}
            onOpenStore={openStore}
            onOpenHome={() => {
              setHomeTicket(null);
              setScreen("home");
            }}
            onOpenMy={() => setScreen("my")}
            groups={groups}
            onGroupsChange={setGroups}
            currentUserId={user.userId}
            homeTicket={homeTicket}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  groupLayer: { ...StyleSheet.absoluteFill, backgroundColor: "#FFFFFF" },
});
