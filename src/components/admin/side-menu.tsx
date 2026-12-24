"use client"

import { useState, useEffect } from "react"

export function SideMenu() {
  const [items, setItems] = useState<{ label: string; href: string }[]>([])

  useEffect(() => {
    const mountItems = () => {
      setItems([
        { label: "Claims Queue", href: "/admin/claims" },
        { label: "Brands", href: "/admin/brands" },
        { label: "Products", href: "/admin/products" },
        { label: "Promotions", href: "/admin/promotions" },
        { label: "Payments", href: "/admin/payments" },
        { label: "Revenue", href: "/admin/revenue" },
        { label: "Users", href: "/admin/users" },
        { label: "Support", href: "/admin/support" },
        { label: "Activity", href: "/admin/activity" },
      ])
    }

    mountItems()
  }, [])

  return (
    <div className="flex-shrink-0 w-64 bg-gray-50 border-right">
      <div className="p-4 border-b border-gray-200">
        <h2 className="textFont font-medium text-lg text-gray-800">RankTheProduct Admin</h2>
      </div>
      <ul className="p-2 space-y-1">
        {items.map((item, index) => (
          <li key={index}>
            <a
              href={item.href}
              className="block rounded-md px-3 py-2 text-sm text-gray-600 hover:text-gray-800 hover:bg-gray-100 transition-colors"
            >
              {item.label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}
