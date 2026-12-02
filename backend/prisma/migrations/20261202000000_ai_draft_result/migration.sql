-- 슬롯에 마지막으로 돌려준 초안 { source, designIds }. 앱이 응답을 받기 전에 꺼졌을 때 같은 초안을 다시 주기 위해 (12/2)
ALTER TABLE `shared_ticket_invitees` ADD COLUMN `ai_draft_result` JSON NULL;
