import {
  Button,
  DialogBackdrop,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogPositioner,
  DialogRoot,
  DialogTitle,
  Portal,
} from '@chakra-ui/react';

export default function FormDialog({
  open,
  onClose,
  title,
  submitLabel,
  onSubmit,
  cancelLabel = 'Cancel',
  maxW = 'lg',
  children,
}) {
  return (
    <DialogRoot
      open={open}
      onOpenChange={({ open: nextOpen }) => {
        if (!nextOpen) {
          onClose();
        }
      }}
      placement="center"
      motionPreset="slide-in-bottom"
    >
      <Portal>
        <DialogBackdrop bg="rgba(15, 23, 42, 0.72)" backdropFilter="blur(4px)" />
        <DialogPositioner px="4">
          <DialogContent
            bg="surface.panel"
            border="1px solid"
            borderColor="border.default"
            borderRadius="2xl"
            maxW={maxW}
            color="text.primary"
            boxShadow="0 24px 80px rgba(15, 23, 42, 0.45)"
          >
            <DialogHeader pb="2">
              <DialogTitle fontWeight="700">{title}</DialogTitle>
            </DialogHeader>
            <DialogBody>{children}</DialogBody>
            <DialogFooter gap="2" pt="2">
              <Button bg="brand.primary" color="black" fontWeight="600" borderRadius="xl" _hover={{ bg: 'brand.hover' }} onClick={onSubmit}>
                {submitLabel}
              </Button>
              <Button variant="ghost" color="text.muted" borderRadius="xl" _hover={{ bg: 'action.ghostHover' }} onClick={onClose}>
                {cancelLabel}
              </Button>
            </DialogFooter>
          </DialogContent>
        </DialogPositioner>
      </Portal>
    </DialogRoot>
  );
}