import type { ReactNode } from "react";

export const metadata = {
    title: "Iteration Industries",
    description: "Industrial excellence through iteration."
};

export default function RootLayout({
    children
}: {
    children: ReactNode;
}) {
    return (
        <html lang="en">
            <body style={{ margin: 0 }}>{children}</body>
        </html>
    );
}