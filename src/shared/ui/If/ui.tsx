import type { ReactNode } from "react";

interface IProps {
  condition: boolean;
  children: ReactNode;
}

export const If = ({ condition, children }: IProps) => <>{condition ? children : undefined}</>;
