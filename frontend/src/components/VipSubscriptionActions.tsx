import { clearStickerCatalog } from "../lib/sticker-catalog";
import { ErrorCode, type VipPlan } from "@mind-do/shared";
import { useEffect, useRef, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import {
  ApiError,
  cancelMyVipSubscription,
  getMyVipStatus,
  subscribeToVip,
} from "../lib/api";

const plans = { MONTHLY: "월간", YEARLY: "연간" } satisfies Record<
  VipPlan,
  string
>;
const dateFormat = new Intl.DateTimeFormat("ko-KR", {
  dateStyle: "medium",
  timeZone: "Asia/Seoul",
});

export default function VipSubscriptionActions({
  onSubscriptionChanged,
}: {
  onSubscriptionChanged?: () => void;
}) {
  const [status, setStatus] = useState<
    Awaited<ReturnType<typeof getMyVipStatus>> | "error" | null
  >(null);
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState(false);
  const changing = useRef(false);

  useEffect(() => {
    let active = true;
    void getMyVipStatus().then(
      (result) => {
        if (active) setStatus(result);
      },
      () => {
        if (active) setStatus("error");
      },
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  function reload() {
    setStatus(null);
    setAttempt((value) => value + 1);
  }

  async function changeSubscription(plan?: VipPlan) {
    if (!status || status === "error" || changing.current) return;
    changing.current = true;
    setPending(true);
    try {
      const subscription = plan
        ? await subscribeToVip(plan)
        : await cancelMyVipSubscription();
      clearStickerCatalog();
      setStatus({ ...status, subscription });
      onSubscriptionChanged?.();
    } catch (error) {
      const code = error instanceof ApiError ? error.code : undefined;
      if (
        code === ErrorCode.ALREADY_SUBSCRIBED ||
        code === ErrorCode.SUBSCRIPTION_ALREADY_CANCELED ||
        code === ErrorCode.ACTIVE_SUBSCRIPTION_NOT_FOUND ||
        code === ErrorCode.VIP_TEST_GRANT_NOT_ALLOWED
      )
        reload();
      Alert.alert(
        "VIP 이용권",
        code === ErrorCode.VIP_TEST_GRANT_NOT_ALLOWED
          ? "이 계정은 테스트 이용권을 신청할 수 없어요."
          : "요청을 완료하지 못했어요. 이용권 상태를 확인해 주세요.",
      );
    } finally {
      changing.current = false;
      setPending(false);
    }
  }

  function button(label: string, onPress: () => void) {
    return (
      <Pressable
        accessibilityRole="button"
        disabled={pending}
        onPress={onPress}
        style={styles.button}
      >
        <Text style={styles.buttonText}>{pending ? "처리 중" : label}</Text>
      </Pressable>
    );
  }

  if (status === "error") return button("상태 조회 실패 · 다시 시도", reload);
  if (!status)
    return <Text style={styles.copy}>VIP 상태를 불러오는 중이에요.</Text>;

  const { subscription, canTestSubscribe } = status;
  if (subscription) {
    const end = dateFormat.format(new Date(subscription.expiresAt));
    return (
      <View style={styles.actions}>
        <Text style={styles.title}>
          VIP {plans[subscription.plan]}{" "}
          {subscription.canceledAt ? "해지 예정" : "이용 중"}
        </Text>
        <Text style={styles.copy}>{end}까지 이용할 수 있어요.</Text>
        {!subscription.canceledAt &&
          button("구독 해지", () =>
            Alert.alert("VIP 해지", end + "까지 혜택은 유지돼요.", [
              { text: "닫기", style: "cancel" },
              {
                text: "해지",
                style: "destructive",
                onPress: () => void changeSubscription(),
              },
            ]),
          )}
      </View>
    );
  }

  return (
    <View style={styles.actions}>
      <Text style={styles.title}>이용 중인 VIP 이용권이 없어요.</Text>
      {canTestSubscribe ? (
        <>
          <Text style={styles.copy}>
            테스트 이용권은 실제 결제가 발생하지 않아요.
          </Text>
          {button(
            "월간 테스트 이용권 신청",
            () => void changeSubscription("MONTHLY"),
          )}
          {button(
            "연간 테스트 이용권 신청",
            () => void changeSubscription("YEARLY"),
          )}
        </>
      ) : (
        <Text style={styles.copy}>유료 구독은 준비 중이에요.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  actions: { gap: 8 },
  title: { color: "#282B33", fontSize: 16, fontWeight: "700" },
  copy: { color: "#767A85", fontSize: 13 },
  button: {
    backgroundColor: "#0750ED",
    padding: 12,
    borderRadius: 12,
    alignItems: "center",
  },
  buttonText: { color: "#FFFFFF", fontWeight: "700" },
});
