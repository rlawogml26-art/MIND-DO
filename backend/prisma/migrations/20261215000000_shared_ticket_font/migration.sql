-- 공동 티켓 글꼴 (12/15): 공동 쪽 글자(제목·날짜·그룹명)를 그룹 전원에게 같은 글꼴로 그린다.
-- 생성할 때만 정하고 고칠 수 없다. 기존 공동 티켓은 비어 있어 디자인 파일의 글꼴을 그대로 쓴다.

-- AlterTable
ALTER TABLE `shared_tickets` ADD COLUMN `font` VARCHAR(30) NULL;
