import { useState } from "react"
import { Text as RowText } from "@expo/ui"
import {
  Box,
  DropdownMenuGroup,
  DropdownMenuPopup,
  Icon,
  SelectableDropdownMenuItem,
  Text,
} from "@expo/ui/jetpack-compose"
import check from "@expo/material-symbols/check.xml"
import { localeNames, locales } from "@workspace/i18n"
import type { LanguageRow, LanguageRowInput } from "./language-row"

/**
 * ANDROID: the row shows the current language under its name; a tap opens Material 3's menu for "a choice of one
 * option" (`SelectableDropdownMenuItem` in a `DropdownMenuPopup`, Expo UI's Jetpack Compose docs): the chosen language
 * has a highlighted background and a check mark (Material Symbols' own `check`, from `@expo/material-symbols`).
 * A tap picks a language and closes the menu; a tap outside closes it. Compose defaults, no colours of our own.
 * iOS keeps SwiftUI's menu picker: see language-row.tsx.
 */
export function useLanguageRow({ locale, setLocale, textFont }: LanguageRowInput): LanguageRow {
  const [open, setOpen] = useState(false)
  const style = textFont.fontFamily ? { fontFamily: textFont.fontFamily } : {}

  return {
    supporting: <RowText textStyle={textFont}>{localeNames[locale] ?? locale}</RowText>,
    onPress: () => setOpen(true),
    // The menu anchors to its parent Box: here the end of the row, where iOS opens its menu too.
    trailing: (
      <Box>
        <DropdownMenuPopup expanded={open} onDismissRequest={() => setOpen(false)}>
          <DropdownMenuGroup>
            {locales.map((each, index) => (
              <SelectableDropdownMenuItem
                key={each}
                selected={each === locale}
                shapes={{ index, count: locales.length }}
                onClick={() => {
                  setOpen(false)
                  if (each !== locale) setLocale(each)
                }}
              >
                <SelectableDropdownMenuItem.Text>
                  <Text style={style}>{localeNames[each] ?? each}</Text>
                </SelectableDropdownMenuItem.Text>
                <SelectableDropdownMenuItem.SelectedLeadingIcon>
                  <Icon source={check} size={20} />
                </SelectableDropdownMenuItem.SelectedLeadingIcon>
              </SelectableDropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuPopup>
      </Box>
    ),
  }
}
