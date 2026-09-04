import React from "react";

export function CustomToothIcon({
  size = 20,
  color = "currentColor",
  strokeWidth = 2,
  className = "",
  ...props
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      <path d="M18.8 6.4c-1.2-1.7-3.4-2.4-5.2-1.7L12 5.3l-1.6-.6c-1.8-.7-4 0-5.2 1.7C4 8.2 4.4 11 5.9 12.8L8 15.6c.5.6 1 2.3 1 3.4 0 .9.8 2 2 2h2c1.2 0 2-1.1 2-2 0-1.1.5-2.8 1-3.4l2.1-2.8c1.5-1.8 1.9-4.6.7-6.4z" />
      <path d="M12 18v3" />
      <path d="M12 9a2 2 0 0 1-2 2" />
    </svg>
  );
}
