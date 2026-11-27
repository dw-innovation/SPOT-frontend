import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { toast } from "react-toastify";

import {
  fetchNLToSpotQueryTransformation,
  validateSpotQuery,
} from "@/lib/apiServices";
import useChatStore from "@/stores/useChatStore";
import useGlobalStore from "@/stores/useGlobalStore";
import useMapStore from "@/stores/useMapStore";
import useSpotQueryStore from "@/stores/useSpotQueryStore";

// What the NLP API says it had to leave out of the search, e.g. an object no OSM
// tags were found for (type "objectDropped"); the chat API sends none.
// Returns whether any warning was shown.
const showWarnings = (warnings: unknown): boolean => {
  if (!Array.isArray(warnings)) return false;
  let shown = false;
  for (const warning of warnings) {
    if (typeof warning?.message === "string" && warning.message) {
      toast.warning(warning.message);
      shown = true;
    }
  }
  return shown;
};

const NaturalLanguageTransformationStep = () => {
  const nextStep = useGlobalStore((state) => state.nextStep);
  const naturalLanguageSentence = useSpotQueryStore(
    (state) => state.naturalLanguageSentence
  );
  const setSpotQuery = useSpotQueryStore((state) => state.setSpotQuery);
  const setSearchAreaBBox = useSpotQueryStore(
    (state) => state.setSearchAreaBBox
  );
  const setErrorType = useGlobalStore((state) => state.setError);
  const toggleDialog = useGlobalStore((state) => state.toggleDialog);
  const setSearchActive = useGlobalStore((state) => state.setSearchActive);
  const bounds = useMapStore((state) => state.bounds);
  const setChat = useChatStore((state) => state.setChat);
  const resetChat = useChatStore((state) => state.reset);

  const { data, error, isSuccess, isError } = useQuery({
    queryKey: ["transformNLToSpotQuery", naturalLanguageSentence],
    queryFn: () => fetchNLToSpotQueryTransformation(naturalLanguageSentence),
    enabled: !!naturalLanguageSentence,
    retry: false,
  });

  useEffect(() => {
    if (isSuccess && data) {
      // if transformation was successful and returned data
      const spotQuery = data.imr;

      // Nothing to search: the NLP API answers a request map data cannot answer (a travel
      // time, opening hours, prices) with no nodes and a "nothingToSearch" warning. Say so
      // and stop, instead of running an empty search that the query API rejects.
      if (Array.isArray(spotQuery?.nodes) && spotQuery.nodes.length === 0 && !data.history) {
        if (!showWarnings(data.warnings)) {
          toast.warning("This request has nothing to search on the map.");
        }
        setSearchActive(false);
        return;
      }

      // validate SpotQuery
      validateSpotQuery(spotQuery)
        .then(() => {
          setSpotQuery(spotQuery);
          showWarnings(data.warnings);
          // Only the chat API returns a history; it starts a new chat.
          if (data.history) {
            setChat(data.history, data.query);
          } else {
            resetChat();
          }
          if (spotQuery.area.type === "bbox") {
            setSearchAreaBBox([
              bounds[0][1],
              bounds[0][0],
              bounds[1][1],
              bounds[1][0],
            ]);
          }
          nextStep();
        })
        .catch((validationError) => {
          setErrorType(validationError.message, {
            stack: validationError.stack,
          });
          setSearchActive(false);
          toggleDialog("error");
        });
    }
  }, [
    isSuccess,
    data,
    setSpotQuery,
    setChat,
    resetChat,
    bounds,
    nextStep,
    setErrorType,
    toggleDialog,
    setSearchActive,
  ]);

  useEffect(() => {
    if (isError && error) {
      if (typeof error === "object" && error !== null && "message" in error) {
        const err = error as { message: string; stack?: string };
        setErrorType(err.message, { stack: err.stack });
      } else {
        setErrorType("An unexpected error occurred");
      }

      setSearchActive(false);
      toggleDialog("error");
    }
  }, [isError, error, setErrorType, toggleDialog, setSearchActive]);

  // Progress is shown by the status bar above the input.
  return null;
};

export default NaturalLanguageTransformationStep;
