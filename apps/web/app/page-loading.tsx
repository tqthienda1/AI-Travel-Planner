import { Icon } from "./ui-icon";

export default function PageLoading() {
  return (
    <div className="route-loading">
      <output aria-live="polite">
        <Icon name="compass" />
        Đang tải…
      </output>
    </div>
  );
}
