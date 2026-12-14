import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { format, parseISO } from "date-fns";

/** Opens the phone's calendar on a day and reports the day picked, as yyyy-MM-dd. */
export function pickDate(value: string, onPick: (iso: string) => void): void {
  DateTimePickerAndroid.open({
    value: parseISO(value),
    mode: "date",
    maximumDate: new Date(2100, 0, 1),
    onChange: (e, d) => {
      if (e.type === "set" && d) onPick(format(d, "yyyy-MM-dd"));
    },
  });
}
