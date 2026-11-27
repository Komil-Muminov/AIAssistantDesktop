import { Button } from "antd";
import { SUGGESTIONS } from "@/shared/config";

interface IProps {
  onPick: (text: string) => void;
}

export const EmptyState = ({ onPick }: IProps) => (
  <div className="m-auto flex flex-col items-center gap-3 text-center">
    <span className="chat__orb" />
    <p className="m-0 text-[15px]">Привет! Я Феномен. Что сделать?</p>
    <div className="flex max-w-95 flex-wrap justify-center gap-1.5">
      {SUGGESTIONS.map((s) => (
        <Button key={s} size="small" shape="round" onClick={() => onPick(s)}>
          {s}
        </Button>
      ))}
    </div>
  </div>
);
