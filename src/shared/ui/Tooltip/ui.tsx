import { Tooltip as AntTooltip } from "antd";
import type { ReactNode } from "react";

interface IProps {
  title: string;
  children: ReactNode;
}

export const Tooltip = ({ title, children }: IProps) => (
  <AntTooltip title={title} mouseEnterDelay={0.4}>
    {children}
  </AntTooltip>
);
